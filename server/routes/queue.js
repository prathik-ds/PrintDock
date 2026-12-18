const express = require('express');
const {
  getQueueJobs,
  cancelJob,
  pauseJob,
  resumeJob,
  continueManualDuplex,
  reprintJob,
  clearCompletedQueue,
  deleteJob
} = require('../services/queueManager');
const { normalizeIp } = require('../middleware/lanOnly');

const router = express.Router();

router.get('/queue', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  res.json({ jobs: getQueueJobs(limit) });
});

router.delete('/queue/:id', (req, res) => {
  const result = deleteJob(req.params.id);
  if (!result.deleted) {
    return res.status(404).json({ error: 'Job not found' });
  }
  res.json({ success: true });
});

router.post('/queue/clear', (req, res) => {
  const result = clearCompletedQueue();
  res.json({ success: true, ...result });
});

router.post('/cancel', (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: 'jobId is required' });
  const job = cancelJob(jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ job });
});

router.post('/pause', (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: 'jobId is required' });
  const job = pauseJob(jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ job });
});

router.post('/resume', (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: 'jobId is required' });
  const job = resumeJob(jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ job });
});

router.post('/duplex-continue', async (req, res) => {
  try {
    const { jobId } = req.body;
    if (!jobId) return res.status(400).json({ error: 'jobId is required' });
    const job = await continueManualDuplex(jobId);
    res.json({ job });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/reprint', (req, res) => {
  try {
    const { jobId } = req.body;
    if (!jobId) return res.status(400).json({ error: 'jobId is required' });
    const clientIp = normalizeIp(req.ip || req.socket?.remoteAddress);
    const deviceName = req.headers['x-device-name'] || clientIp;
    const job = reprintJob(jobId, clientIp, deviceName);
    res.json({ job });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

