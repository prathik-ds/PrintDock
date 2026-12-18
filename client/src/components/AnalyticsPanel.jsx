import React, { useEffect, useState } from 'react';
import { BarChart3, FileText, Users, Printer } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function AnalyticsPanel({ currencySymbol = '$' }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiRequest('/api/analytics')
      .then(setData)
      .catch(() => { });
  }, []);

  if (!data) {
    return <div className="glass-card p-8 text-center text-slate-400">Loading print shop reports...</div>;
  }

  const { totals, daily, monthly, topDevices, topPrinters } = data;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="glass-card p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-500" /> Total Pages Printed
            </p>
            <p className="text-2xl font-bold mt-1">{totals.totalPages}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {totals.bwPages} B&W • {totals.colorPages} Color
            </p>
          </div>

          <div className="glass-card p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-500" /> Total Print Jobs
            </p>
            <p className="text-2xl font-bold mt-1">{totals.totalJobs}</p>
          </div>

          <div className="glass-card p-4">
            <p className="text-xs text-slate-500 uppercase font-semibold flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5 text-amber-500" /> Top Printer
            </p>
            <p className="text-sm font-bold mt-1 truncate">{topPrinters[0]?.printer || '—'}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {topPrinters[0] ? `${topPrinters[0].pages} pages` : 'No data'}
            </p>
          </div>
        </div>

        {/* Daily & Monthly Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card p-5">
            <h3 className="font-bold text-base mb-3">Daily Report (Last 30 Days)</h3>
            {daily.length === 0 ? (
              <p className="text-xs text-slate-400">No daily data yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {daily.map((d) => (
                  <div
                    key={d.day}
                    className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <span className="font-medium">{d.day}</span>
                    <span className="text-xs text-slate-500">
                      {d.jobs} jobs • {d.pages} pages
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-5">
            <h3 className="font-bold text-base mb-3">Monthly Summary</h3>
            {monthly.length === 0 ? (
              <p className="text-xs text-slate-400">No monthly data yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {monthly.map((m) => (
                  <div
                    key={m.month}
                    className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <span className="font-medium">{m.month}</span>
                    <span className="text-xs text-slate-500">
                      {m.jobs} jobs • {m.pages} pages
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Devices */}
          <div className="glass-card p-5">
            <h3 className="font-bold text-base mb-3 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" /> Top Devices / Users
            </h3>
            {topDevices.length === 0 ? (
              <p className="text-xs text-slate-400">No device data yet.</p>
            ) : (
              <div className="space-y-2">
                {topDevices.map((u, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <span className="font-medium truncate max-w-[180px]">{u.device}</span>
                    <span className="text-xs text-slate-500">
                      {u.jobs} jobs • {u.pages} pages
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Most Used Printers */}
          <div className="glass-card p-5">
            <h3 className="font-bold text-base mb-3 flex items-center gap-2">
              <Printer className="w-4 h-4 text-indigo-500" /> Most Used Printers
            </h3>
            {topPrinters.length === 0 ? (
              <p className="text-xs text-slate-400">No printer usage yet.</p>
            ) : (
              <div className="space-y-2">
                {topPrinters.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-sm p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <span className="font-medium truncate">{p.printer}</span>
                    <span className="text-xs text-slate-500">
                      {p.jobs} jobs • {p.pages} pages
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      );
}

