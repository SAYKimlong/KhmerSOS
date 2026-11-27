import React from 'react';
import {
  Shield,
  LayoutDashboard,
  Compass,
  Volume2,
  VolumeX,
  Eye,
  MapPin,
  Radio
} from 'lucide-react';
import { LayoutVariant, GPSLocation } from '../types.ts';

interface NavigationBarProps {
  currentLayout: LayoutVariant;
  onSelectLayout: (layout: LayoutVariant) => void;
  isListening: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onEnterStealth: () => void;
  location: GPSLocation;
  isDarkMode: boolean;
}

export const NavigationBar: React.FC<NavigationBarProps> = ({
  currentLayout,
  onSelectLayout,
  isListening,
  soundEnabled,
  onToggleSound,
  onEnterStealth,
  location,
  isDarkMode
}) => {
  const navItems: { id: LayoutVariant; label: string; icon: React.ReactNode; shortLabel: string }[] = [
    {
      id: 'shield',
      label: 'Passenger Guard',
      shortLabel: 'Guard',
      icon: <Shield className="w-4 h-4" />
    },
    {
      id: 'command',
      label: 'Command Center',
      shortLabel: 'Command',
      icon: <LayoutDashboard className="w-4 h-4" />
    },
    {
      id: 'hud',
      label: 'Live Map HUD',
      shortLabel: 'Map HUD',
      icon: <Compass className="w-4 h-4" />
    }
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl shadow-lg transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Brand Identity & Status */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
            isListening
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 shadow-sm shadow-emerald-500/20'
              : 'bg-slate-900 text-slate-400 border border-slate-800'
          }`}>
            <Shield className="w-5 h-5" />
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">
                KhmerSOS
              </span>
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold tracking-wide uppercase ${
                isListening
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700/60'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  isListening ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`} />
                {isListening ? 'Guard Active' : 'Standby'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate max-w-[150px] md:max-w-xs">
              Phnom Penh Transit Passenger Safety
            </p>
          </div>
        </div>

        {/* Center: Primary Navigation Tabs */}
        <nav aria-label="Main Navigation" className="flex items-center p-1 rounded-xl bg-slate-900/90 border border-slate-800 shadow-inner">
          {navItems.map(item => {
            const isActive = currentLayout === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectLayout(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white font-semibold shadow-md shadow-emerald-950/50'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {item.icon}
                <span className="hidden md:inline">{item.label}</span>
                <span className="inline md:hidden">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Global Utilities */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* GPS Quick Pill (Medium screens and up) */}
          <div className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] text-slate-400 font-mono">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate max-w-[110px]">{location.addressSnippet.split('(')[0].trim()}</span>
            <span className="text-[10px] text-slate-500 font-normal">±{location.accuracy}m</span>
          </div>

          {/* Alarm Siren Mute Toggle */}
          <button
            onClick={onToggleSound}
            className={`p-2 rounded-xl text-xs transition-colors border ${
              soundEnabled
                ? 'bg-slate-900/80 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                : 'bg-rose-950/40 border-rose-800/60 text-rose-400 hover:bg-rose-900/40'
            }`}
            title={soundEnabled ? 'Alarm Siren Enabled (Click to Mute)' : 'Alarm Siren Muted (Click to Enable)'}
            aria-label="Toggle siren sound"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-rose-400" />
            )}
          </button>

          {/* Stealth Mode / Taxi Meter Disguise Toggle */}
          <button
            onClick={onEnterStealth}
            className="p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-colors"
            title="Stealth Mode (Taxi Meter Disguise Screen)"
            aria-label="Activate stealth mode"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
