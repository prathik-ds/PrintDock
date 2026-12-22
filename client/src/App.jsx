import React, { useEffect, useState, useCallback } from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { apiRequest, socket } from './api/client';
import Navbar from './components/Navbar';
import StatusBanner from './components/StatusBanner';
import UploadZone from './components/UploadZone';
import FilePreview from './components/FilePreview';
import PrintOptions from './components/PrintOptions';
import QueuePanel from './components/QueuePanel';
import HistoryPanel from './components/HistoryPanel';
import AnalyticsPanel from './components/AnalyticsPanel';
import AdminPanel from './components/AdminPanel';

const DEFAULT_OPTIONS = {
  paperSize: 'A4',
  orientation: 'portrait',
  copies: 1,
  pageRange: 'All',
  pageSubset: 'all',
  colorMode: 'bw',
  duplex: 'single',
  quality: 'normal',
  scaling: 'fit',
  customScalePercent: 100,
  margins: 'normal',
  collate: true,
  tray: 'Auto Select',
  customProperties: ''
};

export default function App() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('printshop_dark') === 'true');
  const [activeTab, setActiveTab] = useState('print');
  const [isConnected, setIsConnected] = useState(socket.connected);

  const [statusData, setStatusData] = useState(null);
  const [printers, setPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [recentFiles, setRecentFiles] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [presets, setPresets] = useState([]);
  const [estimate, setEstimate] = useState(null);
  const [printCode, setPrintCode] = useState('');
  const [printing, setPrinting] = useState(false);

  const [queueJobs, setQueueJobs] = useState([]);
  const [history, setHistory] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [qrModal, setQrModal] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('printshop_dark', String(darkMode));
  }, [darkMode]);

  const notify = useCallback((toast) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadInitialData = useCallback(async () => {
    try {
      const [st, pr, fl, q, hs, ps] = await Promise.all([
        apiRequest('/api/status'),
        apiRequest('/api/printers'),
        apiRequest('/api/files/recent'),
        apiRequest('/api/queue'),
        apiRequest('/api/history'),
        apiRequest('/api/presets')
      ]);
      setStatusData(st);
      setPrinters(pr.printers || []);
      if (!selectedPrinter && pr.printers?.length > 0) {
        const def = pr.printers.find((p) => p.is_default) || pr.printers[0];
        setSelectedPrinter(def.system_name);
      }
      setRecentFiles(fl.files || []);
      setQueueJobs(q.jobs || []);
      setHistory(hs.history || []);
      setPresets(ps.presets || []);
    } catch {
      // Handled by offline indicator
    }
  }, [selectedPrinter]);

  useEffect(() => {
    loadInitialData();
    const interval = setInterval(() => {
      apiRequest('/api/status').then(setStatusData).catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, [loadInitialData]);

  // Socket.IO Real-time listeners
  useEffect(() => {
    const onConnect = () => {
      setIsConnected(true);
      loadInitialData();
    };
    const onDisconnect = () => setIsConnected(false);
    const onQueueUpdated = (jobs) => {
      setQueueJobs(jobs);
      apiRequest('/api/status').then(setStatusData).catch(() => {});
    };
    const onPrintersUpdated = (list) => {
      setPrinters(list.filter((p) => p.enabled));
    };
    const onNotification = (n) => {
      notify(n);
      if (n.title === 'Print Completed' || n.title === 'Print Failed') {
        apiRequest('/api/history').then((r) => setHistory(r.history || [])).catch(() => {});
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('queue:updated', onQueueUpdated);
    socket.on('printers:updated', onPrintersUpdated);
    socket.on('notification', onNotification);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('queue:updated', onQueueUpdated);
      socket.off('printers:updated', onPrintersUpdated);
      socket.off('notification', onNotification);
    };
  }, [loadInitialData, notify]);

  // Recalculate price / time / ink estimate
  useEffect(() => {
    const activeFile = selectedFiles[0];
    if (!activeFile) {
      setEstimate(null);
      return;
    }
    const totalPages = selectedFiles.reduce((acc, f) => acc + (f.page_count || 1), 0);
    apiRequest('/api/estimate', {
      method: 'POST',
      body: {
        totalPages,
        pageRange: selectedFiles.length === 1 ? options.pageRange : 'All',
        pageSubset: options.pageSubset || 'all',
        copies: options.copies,
        colorMode: options.colorMode,
        paperSize: options.paperSize,
        duplex: options.duplex,
        quality: options.quality
      }
    })
      .then((res) => setEstimate(res.estimate))
      .catch(() => {});
  }, [selectedFiles, options]);

  function handleFilesUploaded(newFiles) {
    setRecentFiles((prev) => [...newFiles, ...prev.filter((p) => !newFiles.some((n) => n.id === p.id))]);
    setSelectedFiles(newFiles);
  }

  function handleSelectRecent(file) {
    setSelectedFiles((prev) => {
      const exists = prev.some((f) => f.id === file.id);
      if (exists) return prev.filter((f) => f.id !== file.id);
      return [...prev, file];
    });
  }

  async function handlePrint() {
    if (selectedFiles.length === 0) return;
    setPrinting(true);
    try {
      const res = await apiRequest('/api/print', {
        method: 'POST',
        body: {
          fileIds: selectedFiles.map((f) => f.id),
          printerName: selectedPrinter,
          options,
          printCode: printCode || null
        }
      });
      notify({
        type: 'success',
        title: 'Sent to Printer',
        message: res.message
      });
      setPrintCode('');
      setActiveTab('queue');
    } catch (err) {
      notify({ type: 'error', title: 'Print Error', message: err.message });
    } finally {
      setPrinting(false);
    }
  }

  async function handleSavePreset(name, opts) {
    try {
      const res = await apiRequest('/api/presets', {
        method: 'POST',
        body: { name, options: opts }
      });
      setPresets((prev) => [res.preset, ...prev]);
      notify({ type: 'success', title: 'Preset Saved', message: `"${name}" added to templates` });
    } catch (err) {
      notify({ type: 'error', title: 'Failed', message: err.message });
    }
  }

  async function openQrModal() {
    try {
      const data = await apiRequest('/api/qr');
      setQrModal(data);
    } catch {
      notify({ type: 'error', title: 'QR Error', message: 'Could not generate QR code' });
    }
  }

  const activeQueueCount = queueJobs.filter((j) =>
    ['Pending', 'Converting', 'Printing', 'Paused'].includes(j.status)
  ).length;

  return (
    <div className="min-h-screen pb-24 md:pb-10 bg-zinc-50 dark:bg-zinc-950">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        isConnected={isConnected}
        queueCount={activeQueueCount}
        shopName={statusData?.shopName}
        onOpenQr={openQrModal}
      />

      {/* Toast Notifications */}
      <div className="fixed top-20 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto glass-card p-3.5 shadow-lg flex items-start gap-3 border-l-4 border-l-blue-600 animate-fade-in"
          >
            {t.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : t.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm">{t.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 break-words">{t.message}</p>
            </div>
            <button
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-4 pt-6">
        <StatusBanner
          statusData={statusData}
          printers={printers}
          onRefreshPrinters={async () => {
            const res = await apiRequest('/api/printers/sync', { method: 'POST' });
            setPrinters((res.printers || []).filter((p) => p.enabled));
            notify({ type: 'info', title: 'Printers Synced', message: 'Refreshed Windows Print Spooler' });
          }}
          onOpenQr={openQrModal}
        />

        {activeTab === 'print' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <UploadZone
                recentFiles={recentFiles}
                selectedFiles={selectedFiles}
                onFilesUploaded={handleFilesUploaded}
                onSelectRecent={handleSelectRecent}
                maxFileSizeMb={statusData?.maxFileSizeMb || 50}
                onNotify={notify}
              />
              <FilePreview file={selectedFiles[0]} estimate={estimate} />
            </div>

            <div className="lg:col-span-5">
              <PrintOptions
                printers={printers}
                selectedPrinter={selectedPrinter}
                setSelectedPrinter={setSelectedPrinter}
                options={options}
                setOptions={setOptions}
                presets={presets}
                onSavePreset={handleSavePreset}
                requirePrintCode={statusData?.requirePrintCode}
                printCode={printCode}
                setPrintCode={setPrintCode}
                onPrint={handlePrint}
                printing={printing}
                disabled={selectedFiles.length === 0 || printers.length === 0}
                selectedCount={selectedFiles.length}
                estimate={estimate}
              />
            </div>
          </div>
        )}

        {activeTab === 'queue' && (
          <QueuePanel
            jobs={queueJobs}
            onCancel={(jobId) => apiRequest('/api/cancel', { method: 'POST', body: { jobId } })}
            onPause={(jobId) => apiRequest('/api/pause', { method: 'POST', body: { jobId } })}
            onResume={(jobId) => apiRequest('/api/resume', { method: 'POST', body: { jobId } })}
            onContinueDuplex={(jobId) => apiRequest('/api/duplex-continue', { method: 'POST', body: { jobId } })}
            onReprint={(jobId) => apiRequest('/api/reprint', { method: 'POST', body: { jobId } })}
            onDelete={(jobId) => apiRequest(`/api/queue/${jobId}`, { method: 'DELETE' })}
            onClearCompleted={() => apiRequest('/api/queue/clear', { method: 'POST' })}
          />
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            history={history}
            onRefresh={() => apiRequest('/api/history').then((r) => setHistory(r.history || []))}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsPanel currencySymbol={statusData?.pricing?.currencySymbol || '$'} />
        )}

        {activeTab === 'admin' && (
          <AdminPanel
            onNotify={notify}
            onPrintersChanged={() =>
              apiRequest('/api/printers').then((r) => setPrinters(r.printers || []))
            }
            onStatusRefresh={() => apiRequest('/api/status').then(setStatusData)}
          />
        )}
      </main>

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Scan to Print from Phone</h3>
              <button onClick={() => setQrModal(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={qrModal.qrDataUrl} alt="Server QR Code" className="w-56 h-56 mx-auto rounded-xl border p-2 bg-white" />
            <div className="space-y-1">
              <p className="font-mono font-bold text-blue-600 dark:text-blue-400 text-sm">{qrModal.url}</p>
              <p className="text-xs text-slate-500">or {qrModal.mdnsUrl} on the same Wi-Fi</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

