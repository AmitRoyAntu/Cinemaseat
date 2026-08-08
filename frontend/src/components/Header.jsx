import React, { useState, useEffect } from 'react';
import { Film, ShieldCheck, Zap, Activity, Clock } from 'lucide-react';
import { API, url, apiFetch } from '../api/contracts.js';

export default function Header({ onOpenTestRunner, activeHold }) {
  const [healthStatus, setHealthStatus] = useState('checking');
  const [ttl, setTtl] = useState(120);

  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await apiFetch(API.health);
        if (res.ok) {
          setHealthStatus('healthy');
        } else {
          setHealthStatus('degraded');
        }
      } catch (err) {
        setHealthStatus('error');
      }
    };
    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-red-600 p-2 rounded-lg flex items-center justify-center text-white shadow-lg shadow-red-600/30">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight flex items-center gap-2">
              CinemaSeat
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                Phase 2
              </span>
            </h1>
            <p className="text-xs text-slate-400 hidden sm:block">Zero Oversell Concurrency Engine</p>
          </div>
        </div>

        <div className="flex items-center space-x-3 sm:space-x-4">
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-300 bg-slate-800/80 px-3 py-1.5 rounded-md border border-slate-700">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>HOLD_TTL: <strong className="text-amber-400">120s</strong></span>
          </div>

          <div className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700">
            <Activity className={`w-3.5 h-3.5 ${healthStatus === 'healthy' ? 'text-emerald-400 animate-pulse' : 'text-red-400'}`} />
            <span className="text-slate-300 font-mono">
              /api/health: {healthStatus === 'healthy' ? '200 OK' : 'OFFLINE'}
            </span>
          </div>

          <button
            onClick={onOpenTestRunner}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300" />
            <span>Scenario Runner</span>
          </button>
        </div>
      </div>
    </header>
  );
}
