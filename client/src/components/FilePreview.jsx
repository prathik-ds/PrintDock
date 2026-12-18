import React from 'react';
import { FileText, Layers, Droplets, Clock, Eye } from 'lucide-react';
import { formatBytes } from '../utils/format';

export default function FilePreview({ file, estimate }) {
  if (!file) {
    return (
      <div className="glass-card p-6 text-center text-slate-400 dark:text-slate-500">
        <Eye className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p className="text-sm font-medium">Upload or select a file to see preview & cost estimate</p>
      </div>
    );
  }

  const ext = (file.extension || '').toLowerCase();
  const isPdf = ext === '.pdf';
  const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext);

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-sm truncate" title={file.original_name}>
            {file.original_name}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {ext.toUpperCase().replace('.', '')} • {formatBytes(file.size_bytes)} • {file.page_count} page(s)
          </p>
        </div>
      </div>

      {/* Preview Box */}
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 h-60 flex items-center justify-center">
        {isPdf ? (
          <iframe
            src={`/api/files/${file.id}/preview#toolbar=0`}
            title="PDF Preview"
            className="w-full h-full"
          />
        ) : isImage ? (
          <img
            src={`/api/files/${file.id}/preview`}
            alt={file.original_name}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <div className="text-center p-4">
            <FileText className="w-12 h-12 mx-auto text-blue-500 mb-2" />
            <p className="text-sm font-medium">Auto-converts to PDF on Print</p>
            <p className="text-xs text-slate-500 mt-1">No manual conversion needed</p>
          </div>
        )}
      </div>

      {/* Live Estimates */}
      {estimate && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Layers className="w-3.5 h-3.5" /> Total Pages
              </div>
              <p className="font-bold text-base mt-0.5">{estimate.totalPages}</p>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Droplets className="w-3.5 h-3.5" /> Est. Ink
              </div>
              <p className="font-bold text-base mt-0.5">{estimate.estimatedInkMl} mL</p>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5" /> Est. Time
              </div>
              <p className="font-bold text-base mt-0.5">~{estimate.estimatedSeconds}s</p>
            </div>
          </div>
      )}
        </div>
      );
}

