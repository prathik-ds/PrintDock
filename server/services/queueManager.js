const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const logger = require('../logger');
const { getDb } = require('../db/database');
const { convertToPdf } = require('./converterService');
const { parsePageRange, filterPageSubset, extractPdfPages, getPdfPageCount } = require('./pdfService');
const { printPdfSilently, getPrinterByName, syncPrinters } = require('./printerService');
const { calculateEstimate, getPricingConfig } = require('./pricingService');

let ioInstance = null;
let isProcessing = false;

function setSocketIo(io) {
  ioInstance = io;
}

function emitEvent(event, payload) {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}

function getQueueJobs(limit = 100) {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM print_jobs
       ORDER BY
         CASE status
           WHEN 'Printing' THEN 1
           WHEN 'Converting' THEN 2
           WHEN 'Pending' THEN 3
           WHEN 'Paused' THEN 4
           ELSE 5
         END,
         created_at DESC
       LIMIT ?`
    )
    .all(limit)
    .map((row) => ({
      ...row,
      options: (() => {
        try {
          return JSON.parse(row.options_json || '{}');
        } catch {
          return {};
        }
      })()
    }));
}

function getJobById(jobId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM print_jobs WHERE id = ?').get(jobId);
  if (!row) return null;
  return {
    ...row,
    options: JSON.parse(row.options_json || '{}')
  };
}

function enqueuePrintJob({ fileRecord, printerName, options = {}, clientIp = '', deviceName = '', printCode = null }) {
  const db = getDb();
  const printer = getPrinterByName(printerName);
  if (!printer) {
    throw new Error(`Printer "${printerName}" not found`);
  }
  if (!printer.enabled) {
    throw new Error(`Printer "${printer.display_name}" is currently disabled by admin`);
  }

  const normalizedOptions = {
    paperSize: options.paperSize || 'A4',
    orientation: options.orientation || 'portrait',
    copies: Math.max(1, Math.min(100, Number(options.copies) || 1)),
    pageRange: options.pageRange || 'All',
    pageSubset: options.pageSubset || 'all',
    colorMode: options.colorMode === 'color' ? 'color' : 'bw',
    duplex: options.duplex || 'single',
    quality: options.quality || 'normal',
    scaling: options.scaling || 'fit',
    customScalePercent: Number(options.customScalePercent) || 100,
    margins: options.margins || 'normal',
    collate: options.collate !== false,
    tray: options.tray || 'Auto Select',
    customProperties: options.customProperties || ''
  };

  let selectedPagesCount = fileRecord.page_count || 1;
  if (fileRecord.extension.toLowerCase() === '.pdf') {
    const pages = parsePageRange(normalizedOptions.pageRange, fileRecord.page_count || 1);
    const filtered = filterPageSubset(pages, normalizedOptions.pageSubset);
    selectedPagesCount = Math.max(1, filtered.length);
  }

  const estimate = calculateEstimate({
    selectedPages: selectedPagesCount,
    copies: normalizedOptions.copies,
    colorMode: normalizedOptions.colorMode,
    paperSize: normalizedOptions.paperSize,
    duplex: normalizedOptions.duplex,
    quality: normalizedOptions.quality
  });

  const jobId = uuidv4();
  db.prepare(
    `INSERT INTO print_jobs (
      id, file_id, file_name, printer_name, printer_display_name,
      status, progress, options_json, page_count, total_pages_printed,
      copies, color_mode, estimated_cost, client_ip, device_name, print_code_used
    ) VALUES (?, ?, ?, ?, ?, 'Pending', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    jobId,
    fileRecord.id,
    fileRecord.original_name,
    printer.system_name,
    printer.display_name,
    JSON.stringify(normalizedOptions),
    selectedPagesCount,
    estimate.totalPages,
    normalizedOptions.copies,
    normalizedOptions.colorMode,
    estimate.estimatedCost,
    clientIp,
    deviceName,
    printCode
  );

  const job = getJobById(jobId);
  emitEvent('queue:updated', getQueueJobs());
  emitEvent('notification', {
    type: 'info',
    title: 'Job Queued',
    message: `"${fileRecord.original_name}" added to ${printer.display_name}`
  });

  // Trigger automatic processing immediately
  setImmediate(() => processNextJob());
  return job;
}

function updateJobStatus(jobId, updates) {
  const db = getDb();
  const fields = [];
  const values = [];

  for (const [k, v] of Object.entries(updates)) {
    fields.push(`${k} = ?`);
    values.push(v);
  }
  values.push(jobId);

  db.prepare(`UPDATE print_jobs SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  const updated = getJobById(jobId);
  emitEvent('job:progress', updated);
  emitEvent('queue:updated', getQueueJobs());
  return updated;
}

function recordHistory(job, finalStatus, durationMs) {
  const db = getDb();
  const pricing = getPricingConfig();
  db.prepare(
    `INSERT INTO print_history (
      id, job_id, file_name, printer_name, printer_display_name,
      pages, copies, total_pages, color_mode, paper_size, duplex,
      cost, currency, client_ip, device_name, status, duration_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuidv4(),
    job.id,
    job.file_name,
    job.printer_name,
    job.printer_display_name,
    job.page_count,
    job.copies,
    job.total_pages_printed,
    job.color_mode,
    job.options?.paperSize || 'A4',
    job.options?.duplex || 'single',
    job.estimated_cost,
    pricing.currencySymbol,
    job.client_ip,
    job.device_name,
    finalStatus,
    durationMs
  );
}

async function processNextJob() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const db = getDb();
    while (true) {
      const nextJob = db
        .prepare("SELECT * FROM print_jobs WHERE status = 'Pending' ORDER BY created_at ASC LIMIT 1")
        .get();

      if (!nextJob) break;

      const startTime = Date.now();
      const job = getJobById(nextJob.id);
      const fileRecord = db.prepare('SELECT * FROM files WHERE id = ?').get(job.file_id);

      if (!fileRecord || !fs.existsSync(fileRecord.file_path)) {
        updateJobStatus(job.id, {
          status: 'Failed',
          error_message: 'Source file no longer exists on server',
          completed_at: new Date().toISOString()
        });
        recordHistory(job, 'Failed', Date.now() - startTime);
        continue;
      }

      try {
        // Step 1: Convert to PDF if needed
        updateJobStatus(job.id, {
          status: 'Converting',
          progress: 25,
          started_at: new Date().toISOString()
        });

        const { pdfPath, pageCount } = await convertToPdf(fileRecord, job.options);

        // Check if cancelled or paused while converting
        const freshCheck = getJobById(job.id);
        if (!freshCheck || freshCheck.status === 'Cancelled' || freshCheck.status === 'Paused') {
          continue;
        }

        // Step 2: Handle custom page range or odd/even subset extraction if requested
        let printablePdf = pdfPath;
        let actualPageCount = pageCount;
        const hasCustomRange = job.options.pageRange && job.options.pageRange.toLowerCase() !== 'all';
        const hasSubset = job.options.pageSubset && job.options.pageSubset !== 'all';
        if (hasCustomRange || hasSubset) {
          const basePages = parsePageRange(job.options.pageRange, pageCount);
          const pages = filterPageSubset(basePages, job.options.pageSubset);
          if (pages.length === 0) {
            throw new Error(`No ${job.options.pageSubset} pages found in the selected range`);
          }
          actualPageCount = pages.length;
          if (pages.length < pageCount || hasSubset) {
            const rangePdfPath = path.join(config.convertedDir, `${job.id}-range.pdf`);
            await extractPdfPages(pdfPath, rangePdfPath, pages);
            printablePdf = rangePdfPath;
          }
        }

        updateJobStatus(job.id, {
          status: 'Printing',
          progress: 65,
          page_count: actualPageCount
        });

        emitEvent('notification', {
          type: 'info',
          title: 'Printing Started',
          message: `Printing "${job.file_name}" on ${job.printer_display_name}`
        });

        // Step 3: Silent print to Windows Print Spooler (handle Manual Duplex if > 1 page)
        if (job.options.duplex === 'manual') {
          const totalPrintablePages = await getPdfPageCount(printablePdf);
          if (totalPrintablePages > 1) {
            const oddPages = [];
            for (let p = 1; p <= totalPrintablePages; p += 2) oddPages.push(p);

            const oddPdfPath = path.join(config.convertedDir, `${job.id}-odd.pdf`);
            await extractPdfPages(printablePdf, oddPdfPath, oddPages);

            updateJobStatus(job.id, { status: 'Printing', progress: 45, page_count: totalPrintablePages });
            await printPdfSilently(oddPdfPath, job.printer_name, { ...job.options, duplex: 'single' });

            updateJobStatus(job.id, {
              status: 'Waiting for Flip',
              progress: 50,
              error_message: 'Odd pages printed. Flip the paper stack and click Continue.'
            });
            emitEvent('notification', {
              type: 'info',
              title: 'Flip Paper Stack',
              message: `"${job.file_name}": Odd pages printed. Flip paper and click Continue in Queue.`
            });
            continue;
          }
        }

        await printPdfSilently(printablePdf, job.printer_name, job.options);

        const durationMs = Date.now() - startTime;
        const completedJob = updateJobStatus(job.id, {
          status: 'Completed',
          progress: 100,
          completed_at: new Date().toISOString(),
          duration_ms: durationMs
        });

        recordHistory(completedJob, 'Completed', durationMs);
        emitEvent('job:completed', completedJob);
        emitEvent('notification', {
          type: 'success',
          title: 'Print Completed',
          message: `"${job.file_name}" sent to ${job.printer_display_name} (${Math.round(durationMs / 1000)}s)`
        });

        // Refresh printer statuses after printing
        syncPrinters().then((printers) => emitEvent('printers:updated', printers)).catch(() => { });
      } catch (err) {
        const durationMs = Date.now() - startTime;
        logger.error('Print job failed', { jobId: job.id, error: err.message });
        const failedJob = updateJobStatus(job.id, {
          status: 'Failed',
          error_message: err.message,
          completed_at: new Date().toISOString(),
          duration_ms: durationMs
        });
        recordHistory(failedJob, 'Failed', durationMs);
        emitEvent('job:failed', failedJob);
        emitEvent('notification', {
          type: 'error',
          title: 'Print Failed',
          message: `"${job.file_name}": ${err.message}`
        });
      }
    }
  } finally {
    isProcessing = false;
  }
}

function cancelJob(jobId) {
  const job = getJobById(jobId);
  if (!job) return null;
  if (['Completed', 'Cancelled'].includes(job.status)) return job;

  const updated = updateJobStatus(jobId, {
    status: 'Cancelled',
    completed_at: new Date().toISOString()
  });
  recordHistory(updated, 'Cancelled', 0);
  return updated;
}

function pauseJob(jobId) {
  const job = getJobById(jobId);
  if (!job || !['Pending', 'Paused'].includes(job.status)) return job;
  return updateJobStatus(jobId, { status: 'Paused' });
}

function resumeJob(jobId) {
  const job = getJobById(jobId);
  if (!job || job.status !== 'Paused') return job;
  const updated = updateJobStatus(jobId, { status: 'Pending' });
  setImmediate(() => processNextJob());
  return updated;
}

function reprintJob(jobId, clientIp = '', deviceName = '') {
  const db = getDb();
  const oldJob = getJobById(jobId);
  if (!oldJob) throw new Error('Original job not found');

  const fileRecord = db.prepare('SELECT * FROM files WHERE id = ?').get(oldJob.file_id);
  if (!fileRecord || !fs.existsSync(fileRecord.file_path)) {
    throw new Error('Original file has expired or been deleted');
  }

  return enqueuePrintJob({
    fileRecord,
    printerName: oldJob.printer_name,
    options: oldJob.options,
    clientIp: clientIp || oldJob.client_ip,
    deviceName: deviceName || oldJob.device_name
  });
}

function clearCompletedQueue() {
  const db = getDb();
  const result = db
    .prepare("DELETE FROM print_jobs WHERE status IN ('Completed', 'Cancelled', 'Failed')")
    .run();
  emitEvent('queue:updated', getQueueJobs());
  return { deleted: result.changes };
}

function deleteJob(jobId) {
  const db = getDb();
  const result = db.prepare('DELETE FROM print_jobs WHERE id = ?').run(jobId);
  emitEvent('queue:updated', getQueueJobs());
  return { deleted: result.changes > 0 };
}

async function continueManualDuplex(jobId) {
  const db = getDb();
  const job = getJobById(jobId);
  if (!job || job.status !== 'Waiting for Flip') {
    throw new Error('Job is not waiting for paper flip');
  }

  const fileRecord = db.prepare('SELECT * FROM files WHERE id = ?').get(job.file_id);
  if (!fileRecord || !fs.existsSync(fileRecord.file_path)) {
    throw new Error('Source file no longer exists');
  }

  const startTime = Date.now();
  try {
    updateJobStatus(job.id, { status: 'Printing', progress: 80, error_message: null });
    const { pdfPath } = await convertToPdf(fileRecord, job.options);
    let printablePdf = pdfPath;
    const rangePdfPath = path.join(config.convertedDir, `${job.id}-range.pdf`);
    if (fs.existsSync(rangePdfPath)) {
      printablePdf = rangePdfPath;
    }

    const totalPrintablePages = await getPdfPageCount(printablePdf);
    const evenPages = [];
    for (let p = 2; p <= totalPrintablePages; p += 2) evenPages.push(p);

    if (evenPages.length > 0) {
      const evenPdfPath = path.join(config.convertedDir, `${job.id}-even.pdf`);
      await extractPdfPages(printablePdf, evenPdfPath, evenPages);
      await printPdfSilently(evenPdfPath, job.printer_name, { ...job.options, duplex: 'single' });
    }

    const durationMs = Date.now() - startTime;
    const completedJob = updateJobStatus(job.id, {
      status: 'Completed',
      progress: 100,
      completed_at: new Date().toISOString(),
      duration_ms: durationMs
    });
    recordHistory(completedJob, 'Completed', durationMs);
    emitEvent('job:completed', completedJob);
    emitEvent('notification', {
      type: 'success',
      title: 'Manual Duplex Completed',
      message: `"${job.file_name}" finished printing both sides`
    });
    return completedJob;
  } catch (err) {
    const failedJob = updateJobStatus(job.id, {
      status: 'Failed',
      error_message: err.message,
      completed_at: new Date().toISOString()
    });
    recordHistory(failedJob, 'Failed', Date.now() - startTime);
    throw err;
  }
}

module.exports = {
  setSocketIo,
  enqueuePrintJob,
  getQueueJobs,
  getJobById,
  cancelJob,
  pauseJob,
  resumeJob,
  continueManualDuplex,
  reprintJob,
  clearCompletedQueue,
  deleteJob,
  processNextJob
};

