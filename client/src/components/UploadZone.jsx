import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, Image as ImageIcon, CheckCircle2, Clock } from 'lucide-react';
import { uploadFilesWithProgress } from '../api/client';
import { formatBytes } from '../utils/format';

export default function UploadZone({
  recentFiles,
  selectedFiles,
  onFilesUploaded,
  onSelectRecent,
  maxFileSizeMb = 50,
  onNotify
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setUploading(true);
    setProgress(0);
    try {
      const res = await uploadFilesWithProgress(files, setProgress);
      if (res.files?.length > 0) {
        onFilesUploaded(res.files);
        onNotify({
          type: 'success',
          title: 'Upload Complete',
          message: `${res.files.length} file(s) ready to print`
        });
      }
      if (res.errors?.length > 0) {
        onNotify({
          type: 'error',
          title: 'Some files skipped',
          message: res.errors.map((e) => `${e.file}: ${e.error}`).join('; ')
        });
      }
    } catch (err) {
      onNotify({ type: 'error', title: 'Upload Failed', message: err.message });
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="glass-card p-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all ${
          dragging
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 scale-[1.01]'
            : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp,.svg,.zip"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
          <UploadCloud className="w-7 h-7" />
        </div>

        <h3 className="text-base sm:text-lg font-semibold">
          {uploading ? `Uploading... ${progress}%` : 'Tap or Drop Documents to Print'}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          PDF, Word, PowerPoint, Excel, Images (PNG/JPG/WEBP/SVG), TXT, ZIP • Max {maxFileSizeMb} MB
        </p>

        <button
          type="button"
          disabled={uploading}
          className="mt-4 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/20 active:scale-95 transition"
        >
          <UploadCloud className="w-4 h-4" />
          Choose Files from Device
        </button>

        {uploading && (
          <div className="mt-4 w-full max-w-md mx-auto bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {/* Selected / Recent Files */}
      {recentFiles.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Recent Uploaded Files
            </span>
            <span className="text-xs text-slate-400">{selectedFiles.length} selected</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {recentFiles.map((file) => {
              const isSelected = selectedFiles.some((f) => f.id === file.id);
              const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(
                file.extension?.toLowerCase()
              );
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => onSelectRecent(file)}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-300'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 overflow-hidden">
                    {file.thumbnail_path ? (
                      <img
                        src={`/api/files/${file.id}/thumbnail`}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : isImage ? (
                      <ImageIcon className="w-4 h-4 text-blue-500" />
                    ) : (
                      <FileText className="w-4 h-4 text-blue-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{file.original_name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {file.page_count} pg • {formatBytes(file.size_bytes)}
                    </p>
                  </div>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

