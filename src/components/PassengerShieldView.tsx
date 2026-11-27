import React, { useState } from 'react';
import {
  Shield,
  ShieldAlert,
  Mic,
  MicOff,
  MapPin,
  Volume2,
  VolumeX,
  Eye,
  Sliders,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Play,
  Flame,
  HeartPulse,
  Car,
  BookOpen,
  X
} from 'lucide-react';
import { SharedViewProps } from '../types.ts';
import { EMERGENCY_HOTLINES } from '../sos-engine.ts';

export const PassengerShieldView: React.FC<SharedViewProps> = ({
  appState,
  toggleListening,
  micActive,
  audioLevel,
  canvasRef,
  liveTranscript,
  rollingBuffer,
  location,
  triggerOnAnyWord,
  setTriggerOnAnyWord,
  speechLang,
  setSpeechLang,
  injectKhmerPhrase,
  customTestInput,
  setCustomTestInput,
  triggerEmergencyModal,
  soundEnabled,
  setSoundEnabled,
  isDarkMode,
  setIsDarkMode,
  setIsStealthMode,
  database,
  micError,
  speechSupported
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [phrasebookOpen, setPhrasebookOpen] = useState(false);

  const isListening = appState === 'LISTENING';

  // Quick emergency shortcuts for simulator
  const quickTestPhases = [
    { label: 'ជួយផង! (Help)', phrase: 'ជួយផង', cat: 'Police 117', icon: <Shield className="w-3.5 h-3.5 text-blue-400" /> },
    { label: 'ចោរប្លន់! (Robbery)', phrase: 'ចោរប្លន់', cat: 'Police 117', icon: <ShieldAlert className="w-3.5 h-3.5 text-blue-400" /> },
    { label: 'ភ្លើងឆេះ! (Fire)', phrase: 'ភ្លើងឆេះហើយ', cat: 'Fire 118', icon: <Flame className="w-3.5 h-3.5 text-amber-400" /> },
    { label: 'ឡានពេទ្យ! (Ambulance)', phrase: 'ហៅឡានពេទ្យមកភ្លាម', cat: 'SAMU 119', icon: <HeartPulse className="w-3.5 h-3.5 text-rose-400" /> },
    { label: 'ពូឈប់ឡាន! (Forced Stop)', phrase: 'ពូឈប់ឡានភ្លាម ឱ្យខ្ញុំចុះ', cat: 'Transit SOS', icon: <Car className="w-3.5 h-3.5 text-purple-400" /> },
    { label: 'បត់ស្តាំ (Control Normal)', phrase: 'ពូជួយបត់ស្តាំត្រង់ស្តុប', cat: 'Non-Emergency', icon: <Car className="w-3.5 h-3.5 text-emerald-400" /> }
  ];

  return (
    <div className="relative min-h-[calc(100vh-56px)] flex flex-col justify-between max-w-lg mx-auto w-full px-4 pb-6 pt-3">
      {/* Top Status Card */}
      <header className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-xl shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
            isListening ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400'
          }`}>
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
              Passenger Acoustic Guard
              <span className={`inline-block w-1.5 h-1.5 rounded-full ${
                isListening ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'
              }`} />
            </h1>
            <p className="text-[10px] text-slate-400">
              {isListening ? 'Active Listening • Monitoring for distress shouts' : 'Tap center shield to begin transit safety guard'}
            </p>
          </div>
        </div>

        {/* Phrasebook reference button */}
        <button
          onClick={() => setPhrasebookOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 text-xs font-medium transition-colors"
          title="Open Khmer Emergency Phrasebook"
        >
          <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Phrasebook</span>
        </button>
      </header>

      {/* Mic permission banner if needed */}
      {micError && (
        <div className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{micError}</span>
        </div>
      )}

      {/* Main Hero: The Focused Guardian Pulse */}
      <main className="my-auto flex flex-col items-center justify-center text-center py-6">
        {/* Glowing concentric pulse rings */}
        <div className="relative flex items-center justify-center my-6">
          {isListening && (
            <>
              <div className="absolute w-64 h-64 rounded-full bg-emerald-500/10 animate-ping pointer-events-none" style={{ animationDuration: '3s' }} />
              <div className="absolute w-52 h-52 rounded-full bg-emerald-500/15 animate-pulse pointer-events-none" />
            </>
          )}

          {/* Main Tap-To-Guard Circle Button */}
          <button
            onClick={toggleListening}
            className={`relative z-10 w-44 h-44 rounded-full flex flex-col items-center justify-center transition-all duration-300 transform active:scale-95 shadow-2xl ${
              isListening
                ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white shadow-emerald-500/30 border-4 border-emerald-400/40 ring-8 ring-emerald-500/10'
                : 'bg-gradient-to-b from-slate-800 to-slate-900 text-slate-300 hover:text-white shadow-black/50 border-4 border-slate-700/60 ring-8 ring-slate-800/30'
            }`}
          >
            <div className={`p-3 rounded-full mb-1 transition-transform ${isListening ? 'scale-110' : ''}`}>
              {isListening ? <Mic className="w-10 h-10 animate-bounce" /> : <MicOff className="w-10 h-10 text-slate-400" />}
            </div>
            <span className="text-xs font-bold tracking-wider uppercase">
              {isListening ? 'Safe Guard ON' : 'Tap to Start'}
            </span>
            <span className="text-[10px] opacity-80 mt-0.5">
              {isListening ? `${audioLevel}% Audio Level` : 'Khmer Speech Watch'}
            </span>
          </button>
        </div>

        {/* Minimalist Waveform display */}
        <div className="w-full max-w-xs h-10 rounded-xl overflow-hidden bg-slate-900/40 border border-slate-800/60 flex items-center justify-center mb-4 px-2">
          <canvas ref={canvasRef as any} width={280} height={40} className="w-full h-full" />
        </div>

        {/* Real-Time Transcript Pill */}
        <div className="w-full max-w-md min-h-[46px] px-4 py-2 rounded-2xl bg-slate-900/70 border border-slate-800/80 flex items-center justify-center text-center">
          {liveTranscript ? (
            <p className="text-sm font-medium text-emerald-400 font-khmer animate-pulse">
              "{liveTranscript}"
            </p>
          ) : (
            <p className="text-xs text-slate-500 font-khmer">
              {isListening ? 'កំពុងស្ដាប់ពាក្យសង្គ្រោះបន្ទាន់... (Listening for distress calls)' : 'ចុចប៊ូតុងដើម្បីចាប់ផ្ដើម (Tap button to begin)'}
            </p>
          )}
        </div>

        {/* Quick Instant SOS Override Button */}
        <button
          onClick={() => {
            const entry = database[0];
            triggerEmergencyModal(entry, 'MANUAL_PASSENGER_TRIGGER', 1.0, 'MANUAL SOS TRIGGER');
          }}
          className="mt-4 px-6 py-2.5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white font-semibold text-xs tracking-wide shadow-lg shadow-rose-900/40 flex items-center gap-2 border border-rose-400/30 transition-transform active:scale-95"
        >
          <AlertTriangle className="w-4 h-4 animate-bounce" />
          <span>INSTANT MANUAL SOS (5S INTERLOCK)</span>
        </button>
      </main>

      {/* Footer Info: Live GPS & Expandable Testing Drawer */}
      <footer className="space-y-3">
        {/* GPS Location Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="truncate">
              <span className="font-medium text-slate-200 block truncate">
                {location.addressSnippet}
              </span>
              <span className="text-[10px] text-slate-500">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)} • ±{location.accuracy}m
              </span>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 shrink-0 ml-2">
            {location.speed ? `${Math.round(location.speed * 3.6)} km/h` : 'PassApp / Tuk-Tuk'}
          </span>
        </div>

        {/* Expandable Testing & Voice Simulator Drawer */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800/90 shadow-xl overflow-hidden transition-all">
          <button
            onClick={() => setDrawerOpen(!drawerOpen)}
            className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Voice Testing Console & Simulator</span>
            </div>
            {drawerOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
          </button>

          {drawerOpen && (
            <div className="p-3 pt-0 border-t border-slate-800/60 space-y-3">
              {/* Quick Inject Buttons */}
              <div>
                <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                  Simulate Spoken Khmer Phrases (One-Click Trigger):
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {quickTestPhases.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => injectKhmerPhrase(item.phrase)}
                      className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 text-left transition-colors"
                    >
                      <div className="truncate pr-1">
                        <span className="text-[11px] font-khmer font-medium text-slate-200 block truncate">
                          {item.label}
                        </span>
                        <span className="text-[9px] text-slate-400">
                          {item.cat}
                        </span>
                      </div>
                      <Play className="w-3 h-3 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom trigger input */}
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customTestInput}
                  onChange={(e) => setCustomTestInput(e.target.value)}
                  placeholder="Type any phrase e.g. ជួយផង..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customTestInput.trim()) {
                      injectKhmerPhrase(customTestInput.trim());
                    }
                  }}
                />
                <button
                  onClick={() => {
                    if (customTestInput.trim()) injectKhmerPhrase(customTestInput.trim());
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold"
                >
                  Inject
                </button>
              </div>

              {/* Sensitivity & Lang Options */}
              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={triggerOnAnyWord}
                    onChange={(e) => setTriggerOnAnyWord(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-0"
                  />
                  <span>Trigger 5s on any word (Dev Mode)</span>
                </label>
                <button
                  onClick={() => setSpeechLang(speechLang === 'km-KH' ? 'en-US' : 'km-KH')}
                  className="text-emerald-400 font-medium hover:underline"
                >
                  Lang: {speechLang}
                </button>
              </div>
            </div>
          )}
        </div>
      </footer>

      {/* Phrasebook Modal Drawer */}
      {phrasebookOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[80vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">Khmer Emergency Lexicon</h3>
              </div>
              <button
                onClick={() => setPhrasebookOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 text-xs">
              {database.map(entry => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-khmer font-bold text-emerald-400 text-sm">
                        {entry.khmer}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        ({entry.transliteration})
                      </span>
                    </div>
                    <p className="text-slate-300 font-medium">{entry.english}</p>
                    <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">
                      {entry.category} • {entry.action_agency}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      injectKhmerPhrase(entry.khmer);
                      setPhrasebookOpen(false);
                    }}
                    className="px-2 py-1 bg-emerald-600/80 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-semibold"
                  >
                    Test
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

