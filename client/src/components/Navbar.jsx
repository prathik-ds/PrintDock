import React from 'react';
import {
  Printer,
  ListOrdered,
  History,
  BarChart3,
  ShieldCheck,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  QrCode
} from 'lucide-react';

const TABS = [
  { id: 'print', label: 'Print', icon: Printer },
  { id: 'queue', label: 'Queue', icon: ListOrdered },
  { id: 'history', label: 'History', icon: History },
  { id: 'analytics', label: 'Reports', icon: BarChart3 },
  { id: 'admin', label: 'Admin', icon: ShieldCheck }
];

export default function Navbar({
  activeTab,
  setActiveTab,
  darkMode,
  setDarkMode,
  isConnected,
  queueCount,
  shopName,
  onOpenQr
}) {
  return (
    <>
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md no-print">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-tight">{shopName || 'PrintDock'}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                Local Wi-Fi Instant Print Server
              </p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${active
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.id === 'queue' && queueCount > 0 && (
                    <span className="px-1.5 py-0.5 text-xs rounded-full bg-blue-600 text-white font-semibold">
                      {queueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${isConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                }`}
              title={isConnected ? 'Live WebSocket Connected' : 'Reconnecting...'}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isConnected ? 'Live' : 'Offline'}</span>
            </span>

            <button
              onClick={onOpenQr}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Show Wi-Fi QR Code"
            >
              <QrCode className="w-4 h-4" />
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Toggle Dark / Light Mode"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex justify-around py-1.5 px-2 no-print">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-xs font-medium transition ${active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
              {tab.id === 'queue' && queueCount > 0 && (
                <span className="absolute -top-0.5 right-1 px-1.5 text-[10px] rounded-full bg-blue-600 text-white font-bold">
                  {queueCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}

