import React from 'react';
import {
  Pause,
  Play,
  XCircle,
  RotateCcw,
  Trash2,
  Printer,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { getStatusColor, formatDateTime, formatDuration } from '../utils/format';

export default function QueuePanel({
  jobs,
  onCancel,
  onPause,
  onResume,
  onContinueDuplex,
  onReprint,
  onDelete,
  onClearCompleted
}) {
  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-bold">Live Print Queue</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time updates via WebSocket — jobs print automatically without touching the PC
          </p>
        </div>
        {jobs.some((j) => ['Completed', 'Cancelled', 'Failed'].includes(j.status)) && (
          <button
            onClick={onClearCompleted}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Finished
          </button>
        )}
      </div>

      {jobs.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <Printer className="w-12 h-12 mx-auto mb-2 opacity-40" />
          <p className="font-medium">The print queue is empty</p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => {
            const isActive = ['Pending', 'Converting', 'Printing', 'Paused', 'Waiting for Flip'].includes(job.status);
            return (
              <div
                key={job.id}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusColor(job.status)}`}>
                      {job.status}
                    </span>
                    <h4 className="font-semibold text-sm truncate">{job.file_name}</h4>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {job.printer_display_name} • {job.page_count} pg × {job.copies} cop ({job.color_mode === 'color' ? 'Color' : 'B&W'}) •{' '}
                    {job.device_name || job.client_ip} • {formatDateTime(job.created_at)}
                    {job.duration_ms ? ` • ${formatDuration(job.duration_ms)}` : ''}
                  </p>

                  {job.error_message && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {job.error_message}
                    </p>
                  )}

                  {isActive && (
                    <div className="w-full max-w-md bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-blue-600 h-full transition-all duration-300"
                        style={{ width: `${Math.max(10, job.progress || 0)}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {job.status === 'Pending' && (
                    <button
                      onClick={() => onPause(job.id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-600"
                      title="Pause Job"
                    >
                      <Pause className="w-4 h-4" />
                    </button>
                  )}
                  {job.status === 'Waiting for Flip' && (
                    <button
                      onClick={() => onContinueDuplex(job.id)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" /> Flip Paper & Continue
                    </button>
                  )}
                  {job.status === 'Paused' && (
                    <button
                      onClick={() => onResume(job.id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600"
                      title="Resume Job"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                  )}
                  {isActive && (
                    <button
                      onClick={() => onCancel(job.id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                      title="Cancel Job"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  )}
                  {!isActive && (
                    <>
                      <button
                        onClick={() => onReprint(job.id)}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 text-xs font-semibold flex items-center gap-1"
                        title="Reprint"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reprint
                      </button>
                      <button
                        onClick={() => onDelete(job.id)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                        title="Remove from Queue"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {job.status === 'Completed' && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 hidden sm:block" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

