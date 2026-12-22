import React, { useState } from 'react';
import { Printer, Bookmark, Plus, SlidersHorizontal, KeyRound } from 'lucide-react';

export default function PrintOptions({
  printers,
  selectedPrinter,
  setSelectedPrinter,
  options,
  setOptions,
  presets,
  onSavePreset,
  requirePrintCode,
  printCode,
  setPrintCode,
  onPrint,
  printing,
  disabled,
  selectedCount,
  estimate
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [presetName, setPresetName] = useState('');

  const update = (key, value) => setOptions((prev) => ({ ...prev, [key]: value }));

  const activePrinterObj = printers.find((p) => p.system_name === selectedPrinter) || printers[0];
  const trays = activePrinterObj?.trays || ['Auto Select', 'Tray 1', 'Tray 2'];

  return (
    <div className="glass-card p-5 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-base flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-blue-600" />
          Print Settings
        </h3>
        {presets.length > 0 && (
          <select
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            defaultValue=""
            onChange={(e) => {
              const found = presets.find((p) => p.id === e.target.value);
              if (found) setOptions((prev) => ({ ...prev, ...found.options }));
            }}
          >
            <option value="" disabled>
              Apply Preset / Template...
            </option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Printer Selector */}
      <div>
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
          Target Printer
        </label>
        <select
          value={selectedPrinter}
          onChange={(e) => setSelectedPrinter(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium"
        >
          {printers.length === 0 && <option value="">No enabled printers found</option>}
          {printers.map((p) => (
            <option key={p.system_name} value={p.system_name}>
              {p.display_name} ({p.connection_type}) — {p.status}
            </option>
          ))}
        </select>
      </div>

      {/* Core Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Copies
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={options.copies}
            onChange={(e) => update('copies', Math.max(1, Number(e.target.value) || 1))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Color Mode
          </label>
          <select
            value={options.colorMode}
            onChange={(e) => update('colorMode', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="bw">Black & White</option>
            <option value="color">Color</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Paper Size
          </label>
          <select
            value={options.paperSize}
            onChange={(e) => update('paperSize', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="A4">A4</option>
            <option value="A3">A3</option>
            <option value="Letter">Letter</option>
            <option value="Legal">Legal</option>
            <option value="A5">A5</option>
            <option value="Custom">Custom</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Orientation
          </label>
          <select
            value={options.orientation}
            onChange={(e) => update('orientation', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Duplex (Double-Sided)
          </label>
          <select
            value={options.duplex}
            onChange={(e) => update('duplex', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="single">Single Side</option>
            <option value="manual">Manual Duplex (Flip Paper)</option>
            <option value="long">Auto Double Side (Long Edge)</option>
            <option value="short">Auto Double Side (Short Edge)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Page Range
          </label>
          <input
            type="text"
            placeholder="All or 1-3, 5, 7-10"
            value={options.pageRange}
            onChange={(e) => update('pageRange', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Odd / Even Pages
          </label>
          <select
            value={options.pageSubset || 'all'}
            onChange={(e) => update('pageSubset', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="all">All Pages</option>
            <option value="odd">Odd Pages Only</option>
            <option value="even">Even Pages Only</option>
          </select>
        </div>
      </div>

      {/* Advanced Toggle */}
      <button
        type="button"
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
      >
        {showAdvanced ? 'Hide Advanced Print Options ▲' : 'Show Quality, Scaling, Margins, Tray & Presets ▼'}
      </button>

      {showAdvanced && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Quality</label>
              <select
                value={options.quality}
                onChange={(e) => update('quality', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="draft">Draft</option>
                <option value="normal">Normal</option>
                <option value="best">Best</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Scaling</label>
              <select
                value={options.scaling}
                onChange={(e) => update('scaling', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="fit">Fit to Page</option>
                <option value="actual">Actual Size</option>
                <option value="fill">Fill Page</option>
                <option value="custom">Custom %</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Margins</label>
              <select
                value={options.margins}
                onChange={(e) => update('margins', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="normal">Normal</option>
                <option value="none">No Margin</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Paper Tray</label>
              <select
                value={options.tray}
                onChange={(e) => update('tray', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {trays.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-5">
              <input
                id="collate-chk"
                type="checkbox"
                checked={options.collate}
                onChange={(e) => update('collate', e.target.checked)}
                className="rounded text-blue-600"
              />
              <label htmlFor="collate-chk" className="text-sm font-medium">
                Collate Copies
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Custom Printer Properties (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. thick paper, booklet, borderless"
              value={options.customProperties}
              onChange={(e) => update('customProperties', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          {/* Save Favorite Preset */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              placeholder="Save current settings as preset..."
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (presetName.trim()) {
                  onSavePreset(presetName.trim(), options);
                  setPresetName('');
                }
              }}
              className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-xs font-semibold flex items-center gap-1"
            >
              <Bookmark className="w-3.5 h-3.5" /> Save <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Optional One-Time Print Code */}
      {requirePrintCode && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
          <label className="block text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" /> One-Time Print Code Required
          </label>
          <input
            type="text"
            placeholder="Enter 6-character code from counter..."
            value={printCode}
            onChange={(e) => setPrintCode(e.target.value.toUpperCase())}
            className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-sm font-mono uppercase"
          />
        </div>
      )}

      {/* Big Touch-Friendly Print Button */}
      <button
        type="button"
        onClick={onPrint}
        disabled={disabled || printing}
        className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-base sm:text-lg shadow-lg shadow-blue-600/25 active:scale-[0.99] transition flex items-center justify-center gap-3"
      >
        <Printer className="w-6 h-6" />
        {printing
          ? 'Sending to Printer...'
          : selectedCount > 0
            ? `PRINT NOW (${selectedCount} file${selectedCount > 1 ? 's' : ''})`
            : 'Select a File to Print'}
      </button>
    </div>
  );
}

