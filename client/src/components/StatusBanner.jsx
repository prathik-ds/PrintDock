import React from 'react';
import { Printer, Wifi, Activity, Smartphone, RefreshCw, AlertTriangle } from 'lucide-react';
import { getStatusColor } from '../utils/format';

export default function StatusBanner({ statusData, printers, onRefreshPrinters, onOpenQr }) {
  const defaultPrinter =
    printers.find((p) => p.is_default) || printers[0] || statusData?.defaultPrinter;

  const printerStatus = defaultPrinter?.status || 'Offline';
  const isOutOfPaper = printerStatus.toLowerCase().includes('paper');

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
      {/* Printer Status Card */}
      <div className="glass-card p-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Printer Status
          </p>
          <p className="font-semibold text-sm mt-1 truncate" title={defaultPrinter?.display_name}>
            {defaultPrinter?.display_name || 'No Printer Detected'}
          </p>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusColor(printerStatus)}`}>
              {printerStatus}
            </span>
            {defaultPrinter?.ink_level !== null && defaultPrinter?.ink_level !== undefined && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ink: {defaultPrinter.ink_level}%
              </span>
            )}
          </div>
          {isOutOfPaper && (
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Low / Out of paper
            </p>
          )}
        </div>
        <button
          onClick={onRefreshPrinters}
          className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition shrink-0"
          title="Refresh Printers"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Queue Status Card */}
      <div className="glass-card p-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Queue Status
          </p>
          <p className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">
            {statusData?.activeQueueCount ?? 0} <span className="text-sm font-normal text-slate-500">active</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {statusData?.currentJob
              ? `Printing: ${statusData.currentJob.file_name}`
              : 'Spooler idle — ready to print'}
          </p>
        </div>
        <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 shrink-0">
          <Activity className="w-4 h-4" />
        </div>
      </div>

      {/* Server IP & Wi-Fi Card */}
      <div
        onClick={onOpenQr}
        className="glass-card p-4 flex items-start justify-between gap-2 cursor-pointer hover:border-blue-400 transition"
      >
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Server Wi-Fi URL
          </p>
          <p className="font-mono font-semibold text-sm mt-1 text-blue-600 dark:text-blue-400 truncate">
            {statusData?.server?.url || 'Detecting...'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {statusData?.server?.mdnsUrl || 'printshop.local'} • Tap for QR
          </p>
        </div>
        <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 shrink-0">
          <Wifi className="w-4 h-4" />
        </div>
      </div>

      {/* Connected Devices Card */}
      <div className="glass-card p-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Connected Devices
          </p>
          <p className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">
            {statusData?.connectedWebClients ?? 1}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {statusData?.discoveredLanDevicesCount ?? 0} devices on Wi-Fi LAN
          </p>
        </div>
        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 shrink-0">
          <Smartphone className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}

