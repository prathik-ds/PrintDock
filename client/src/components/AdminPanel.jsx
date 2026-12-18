import React, { useEffect, useState } from 'react';
import {
  Lock,
  LogOut,
  Printer,
  KeyRound,
  HardDrive,
  Database,
  Trash2,
  Plus,
  Save,
  Smartphone,
  ScrollText
} from 'lucide-react';
import { apiRequest } from '../api/client';

export default function AdminPanel({ onNotify, onPrintersChanged, onStatusRefresh }) {
  const [token, setToken] = useState(() => localStorage.getItem('printshop_admin_token') || '');
  const [password, setPassword] = useState('');
  const [overview, setOverview] = useState(null);
  const [allPrinters, setAllPrinters] = useState([]);
  const [codes, setCodes] = useState([]);
  const [logs, setLogs] = useState([]);
  const [pricingForm, setPricingForm] = useState({
    bwPerPage: 0.1,
    colorPerPage: 0.5,
    requirePrintCode: false
  });
  const [newCodeNote, setNewCodeNote] = useState('');

  async function loadAdminData() {
    try {
      const [ov, pr, cd, lg] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest('/api/printers?all=true'),
        apiRequest('/api/admin/codes'),
        apiRequest('/api/admin/logs?limit=50')
      ]);
      setOverview(ov);
      setAllPrinters(pr.printers || []);
      setCodes(cd.codes || []);
      setLogs(lg.logs || []);
      setPricingForm({
        bwPerPage: ov.pricing?.bwPerPage ?? 0.1,
        colorPerPage: ov.pricing?.colorPerPage ?? 0.5,
        requirePrintCode: Boolean(ov.settings?.['security.requirePrintCode'])
      });
    } catch (err) {
      if (err.message.includes('401') || err.message.toLowerCase().includes('session')) {
        handleLogout();
      }
    }
  }

  useEffect(() => {
    if (token) loadAdminData();
  }, [token]);

  async function handleLogin(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/admin/login', {
        method: 'POST',
        body: { password }
      });
      localStorage.setItem('printshop_admin_token', res.token);
      setToken(res.token);
      setPassword('');
      onNotify({ type: 'success', title: 'Admin Logged In', message: 'Welcome to Admin Dashboard' });
    } catch (err) {
      onNotify({ type: 'error', title: 'Login Failed', message: err.message });
    }
  }

  function handleLogout() {
    localStorage.removeItem('printshop_admin_token');
    setToken('');
    setOverview(null);
  }

  async function updatePrinter(systemName, patch) {
    try {
      await apiRequest(`/api/printers/${encodeURIComponent(systemName)}`, {
        method: 'PUT',
        body: patch
      });
      await loadAdminData();
      onPrintersChanged();
      onNotify({ type: 'success', title: 'Printer Updated', message: systemName });
    } catch (err) {
      onNotify({ type: 'error', title: 'Update Failed', message: err.message });
    }
  }

  async function saveSettings() {
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: {
          'pricing.bwPerPage': Number(pricingForm.bwPerPage),
          'pricing.colorPerPage': Number(pricingForm.colorPerPage),
          'security.requirePrintCode': pricingForm.requirePrintCode
        }
      });
      onStatusRefresh();
      onNotify({ type: 'success', title: 'Settings Saved', message: 'Pricing and security updated' });
    } catch (err) {
      onNotify({ type: 'error', title: 'Error', message: err.message });
    }
  }

  async function generateCode() {
    try {
      await apiRequest('/api/admin/codes', {
        method: 'POST',
        body: { maxUses: 1, note: newCodeNote }
      });
      setNewCodeNote('');
      loadAdminData();
    } catch (err) {
      onNotify({ type: 'error', title: 'Error', message: err.message });
    }
  }

  async function deleteCode(code) {
    await apiRequest(`/api/admin/codes/${code}`, { method: 'DELETE' });
    loadAdminData();
  }

  async function runBackup() {
    const res = await apiRequest('/api/admin/backup', { method: 'POST' });
    onNotify({ type: 'success', title: 'Backup Created', message: res.backupFile });
  }

  async function runCleanup() {
    const res = await apiRequest('/api/admin/cleanup', { method: 'POST' });
    onNotify({
      type: 'success',
      title: 'Cleanup Complete',
      message: `Removed ${res.removedFiles} expired file(s)`
    });
    loadAdminData();
  }

  if (!token) {
    return (
      <div className="glass-card p-8 max-w-md mx-auto mt-6">
        <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-center">Admin Dashboard</h2>
        <p className="text-xs text-slate-500 text-center mt-1 mb-5">
          Enter administrator password to manage printers, pricing, codes, and logs
        </p>
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="password"
            placeholder="Admin password (default: admin123)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm"
          >
            Unlock Admin Panel
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Admin Control Center</h2>
        <button
          onClick={handleLogout}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" /> Logout
        </button>
      </div>

      {/* Server Health & Storage */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass-card p-4 space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-blue-500" /> Server Health
            </p>
            <p className="text-sm">Uptime: {Math.floor(overview.health.uptimeSeconds / 60)} min</p>
            <p className="text-sm">Node RSS: {overview.health.memoryRssMb} MB</p>
            <p className="text-sm">
              Host RAM Free: {overview.health.freeMemoryMb} / {overview.health.totalMemoryMb} MB
            </p>
          </div>

          <div className="glass-card p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-indigo-500" /> Storage Usage
            </p>
            <p className="text-lg font-bold">{overview.storage.totalMb} MB used</p>
            <div className="flex gap-2">
              <button
                onClick={runBackup}
                className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 text-xs font-semibold"
              >
                Backup DB
              </button>
              <button
                onClick={runCleanup}
                className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 text-xs font-semibold"
              >
                Clean Old Files
              </button>
            </div>
          </div>

          <div className="glass-card p-4 space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-500" /> Network Devices
            </p>
            <p className="text-lg font-bold">{overview.lanDevices.length} LAN devices</p>
            <p className="text-xs text-slate-500">
              {overview.connectedWebClients} active browser sessions
            </p>
          </div>
        </div>
      )}

      {/* Printer Management */}
      <div className="glass-card p-5">
        <h3 className="font-bold text-base mb-3 flex items-center gap-2">
          <Printer className="w-4 h-4 text-blue-600" /> Manage Printers
        </h3>
        <div className="space-y-3">
          {allPrinters.map((p) => (
            <div
              key={p.system_name}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  defaultValue={p.display_name}
                  onBlur={(e) => {
                    if (e.target.value !== p.display_name) {
                      updatePrinter(p.system_name, { displayName: e.target.value });
                    }
                  }}
                  className="font-semibold text-sm bg-transparent border-b border-transparent focus:border-blue-500 outline-none w-full"
                />
                <p className="text-xs text-slate-500">
                  System: {p.system_name} • {p.connection_type} • {p.status}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updatePrinter(p.system_name, { isDefault: true })}
                  disabled={p.is_default}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${p.is_default
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200'
                    }`}
                >
                  {p.is_default ? 'Default' : 'Set Default'}
                </button>
                <button
                  onClick={() => updatePrinter(p.system_name, { enabled: !p.enabled })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${p.enabled
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Security Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-5 space-y-4">
          <h3 className="font-bold text-base">Security Settings</h3>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pricingForm.requirePrintCode}
              onChange={(e) => setPricingForm({ ...pricingForm, requirePrintCode: e.target.checked })}
            />
            Require One-Time Print Code before printing
          </label>
          <button
            onClick={saveSettings}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" /> Save Settings
          </button>
        </div>

        {/* One-Time Print Codes */}
        <div className="glass-card p-5 space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-500" /> One-Time Print Codes
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Customer / Note (optional)"
              value={newCodeNote}
              onChange={(e) => setNewCodeNote(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              onClick={generateCode}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Generate
            </button>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {codes.map((c) => (
              <div
                key={c.code}
                className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60"
              >
                <div>
                  <span className="font-mono font-bold text-sm mr-2">{c.code}</span>
                  <span className="text-slate-500">
                    {c.uses_count}/{c.max_uses} used {c.note ? `• ${c.note}` : ''}
                  </span>
                </div>
                <button onClick={() => deleteCode(c.code)} className="text-rose-500 hover:text-rose-700">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Server Logs */}
      <div className="glass-card p-5">
        <h3 className="font-bold text-base mb-3 flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-slate-500" /> Recent Server Logs
        </h3>
        <div className="bg-slate-950 text-slate-200 font-mono text-xs p-3 rounded-xl max-h-56 overflow-y-auto space-y-1">
          {logs.map((l, idx) => (
            <div key={idx} className="truncate">
              <span className="text-slate-500">{l.timestamp}</span>{' '}
              <span className={l.level === 'error' ? 'text-rose-400' : 'text-emerald-400'}>
                [{l.level}]
              </span>{' '}
              {l.message}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

