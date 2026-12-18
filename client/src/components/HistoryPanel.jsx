import React, { useState } from 'react';
import { Receipt, RefreshCw, X, Printer } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatDateTime, formatDuration, getStatusColor } from '../utils/format';

export default function HistoryPanel({ history, onRefresh }) {
  const [receipt, setReceipt] = useState(null);

  async function openReceipt(id) {
    try {
      const res = await apiRequest(`/api/history/${id}/receipt`);
      setReceipt(res.receipt);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold">Print History & Receipts</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete audit log of all printed jobs, devices, pages, and charges
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {history.length === 0 ? (
        <p className="text-center py-12 text-slate-400 text-sm">No print history recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 uppercase">
                <th className="py-2.5 pr-3">File</th>
                <th className="py-2.5 px-3">Printer</th>
                <th className="py-2.5 px-3">Pages</th>
                <th className="py-2.5 px-3">Device / IP</th>
                <th className="py-2.5 px-3">Duration</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {history.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3">
                    <p className="font-medium truncate max-w-[180px]" title={row.file_name}>
                      {row.file_name}
                    </p>
                    <p className="text-xs text-slate-400">{formatDateTime(row.created_at)}</p>
                  </td>
                  <td className="py-3 px-3 text-xs">{row.printer_display_name}</td>
                  <td className="py-3 px-3 text-xs">
                    {row.pages} × {row.copies} ({row.color_mode === 'color' ? 'Color' : 'B&W'})
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <p>{row.device_name || 'Device'}</p>
                    <p className="text-slate-400 font-mono">{row.client_ip}</p>
                  </td>
                  <td className="py-3 px-3 text-xs">{formatDuration(row.duration_ms)}</td>
                  <td className="py-3 px-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${getStatusColor(row.status)}`}>
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      onClick={() => openReceipt(row.id)}
                      className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100"
                      title="View Receipt"
                    >
                      <Receipt className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between no-print">
              <h3 className="font-bold text-base">Print Receipt</h3>
              <button onClick={() => setReceipt(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-y border-dashed border-slate-300 dark:border-slate-700 py-4 space-y-2 text-sm">
              <div className="text-center mb-3">
                <p className="font-bold text-base">{receipt.shopName}</p>
                <p className="text-xs text-slate-500">{receipt.shopTagline}</p>
                <p className="text-xs font-mono text-slate-400 mt-1">{receipt.receiptNo}</p>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date</span>
                <span>{formatDateTime(receipt.date)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Document</span>
                <span className="truncate font-medium">{receipt.fileName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Printer</span>
                <span>{receipt.printer}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pages × Copies</span>
                <span>
                  {receipt.pages} × {receipt.copies} ({receipt.totalPages} total)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mode / Size</span>
                <span>
                  {receipt.colorMode} • {receipt.paperSize}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Duplex</span>
                <span>{receipt.duplex}</span>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 no-print"
            >
              <Printer className="w-4 h-4" /> Print Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

