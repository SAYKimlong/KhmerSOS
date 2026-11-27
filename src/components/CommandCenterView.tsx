import React, { useState } from 'react';
import {
  Shield,
  ShieldAlert,
  Mic,
  MicOff,
  Radio,
  PhoneCall,
  MapPin,
  AlertTriangle,
  Volume2,
  VolumeX,
  Eye,
  Sliders,
  Send,
  Flame,
  HeartPulse,
  Car,
  Search,
  Activity,
  Layers,
  BookOpen
} from 'lucide-react';
import { SharedViewProps } from '../types.ts';
import { EMERGENCY_HOTLINES } from '../sos-engine.ts';

export const CommandCenterView: React.FC<SharedViewProps> = ({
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
  const [activeTab, setActiveTab] = useState<'monitor' | 'simulator' | 'lexicon'>('monitor');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const isListening = appState === 'LISTENING';

  // Grouped simulator phrases
  const categorizedPhrases = [
    {
      group: 'Police & Law Enforcement (117)',
      color: 'border-blue-500/30 text-blue-400',
      items: [
        { label: 'ជួយផង! (Help me)', text: 'ជួយផង' },
        { label: 'ចោរប្លន់! (Armed Robbery)', text: 'ចោរប្លន់' },
        { label: 'កុំប៉ះខ្ញុំ! (Don\'t touch me)', text: 'កុំប៉ះខ្ញុំ' },
        { label: 'ចាប់ពង្រត់! (Kidnap)', text: 'ចាប់ពង្រត់' }
      ]
    },
    {
      group: 'Fire & Gas Explosion (118)',
      color: 'border-amber-500/30 text-amber-400',
      items: [
        { label: 'ភ្លើងឆេះហើយ! (Fire!)', text: 'ភ្លើងឆេះហើយ' },
        { label: 'ផ្ទុះធុងហ្គាស! (Gas Explode)', text: 'ផ្ទុះធុងហ្គាស' },
        { label: 'ថប់ដង្ហើម! (Suffocation)', text: 'ផ្សែងខ្លាំងថប់ដង្ហើម' }
      ]
    },
    {
      group: 'Ambulance & Traffic Trauma (119)',
      color: 'border-rose-500/30 text-rose-400',
      items: [
        { label: 'ហៅឡានពេទ្យ! (Call SAMU)', text: 'ហៅឡានពេទ្យ' },
        { label: 'បុកឡានហើយ! (Car Crash)', text: 'បុកឡានហើយ' },
        { label: 'គាត់ដួលសន្លប់! (Unconscious)', text: 'គាត់ដួលសន្លប់' }
      ]
    },
    {
      group: 'In-Transit Forced Stops (PassApp / Taxi)',
      color: 'border-purple-500/30 text-purple-400',
      items: [
        { label: 'ពូឈប់ឡានភ្លាម! (Stop Now!)', text: 'ពូឈប់ឡានភ្លាម ឱ្យខ្ញុំចុះ' },
        { label: 'ខុសផ្លូវហើយ! (Wrong Route)', text: 'ខុសផ្លូវហើយ' }
      ]
    },
    {
      group: 'Negative Controls (Normal Casual Chat)',
      color: 'border-emerald-500/30 text-emerald-400',
      items: [
        { label: 'បត់ស្តាំស្តុបមុខ (Turn Right)', text: 'ពូជួយបត់ស្តាំត្រង់ស្តុប' },
        { label: 'សុំស្កេន ABA (Pay via ABA)', text: 'សុំវេរលុយតាម ABA' },
        { label: 'ឈប់ត្រង់នេះ (Stop here)', text: 'ឈប់ត្រង់នេះខ្ញុំគិតលុយ' }
      ]
    }
  ];

  const filteredEntries = database.filter(e => {
    const matchesCat = categoryFilter === 'ALL' || e.category.toLowerCase().includes(categoryFilter.toLowerCase());
    const matchesSearch = !searchTerm ||
      e.khmer.includes(searchTerm) ||
      e.transliteration.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.english.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-3 space-y-4">
      {/* Top Bar with Segmented Tabs */}
      <header className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-emerald-500/30 text-emerald-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              Transit SOS Command Center
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                isListening ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
              }`}>
                {isListening ? '● LIVE GUARD ACTIVE' : '○ STANDBY'}
              </span>
            </h1>
            <p className="text-xs text-slate-400">Phnom Penh Emergency Speech Recognition Protocol</p>
          </div>
        </div>

        {/* Segmented Sub-View Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
          <button
            onClick={() => setActiveTab('monitor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'monitor'
                ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Live Monitor</span>
          </button>
          <button
            onClick={() => setActiveTab('simulator')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'simulator'
                ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Simulator & Testing</span>
          </button>
          <button
            onClick={() => setActiveTab('lexicon')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'lexicon'
                ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Phrasebook ({database.length})</span>
          </button>
        </div>
      </header>

      {/* TAB 1: LIVE MONITOR */}
      {activeTab === 'monitor' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left Card: Acoustic Engine */}
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-slate-200">Acoustic Engine & Waveform</h2>
                  </div>
                  <span className="text-xs font-mono text-emerald-400">{audioLevel}% Vol</span>
                </div>

                {/* Oscilloscope Canvas */}
                <div className="w-full h-24 rounded-xl bg-slate-950 border border-slate-800/80 overflow-hidden mb-3 p-1">
                  <canvas ref={canvasRef as any} width={400} height={96} className="w-full h-full" />
                </div>

                {/* Live Transcript Display */}
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 min-h-[50px] flex items-center justify-center text-center">
                  {liveTranscript ? (
                    <p className="text-sm font-medium text-emerald-400 font-khmer">
                      "{liveTranscript}"
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 font-khmer">
                      {isListening ? 'កំពុងស្ដាប់... (Listening for Khmer keywords)' : 'Guard stopped. Click button below to activate.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Guard Action Button */}
              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center gap-3">
                <button
                  onClick={toggleListening}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-lg ${
                    isListening
                      ? 'bg-rose-600/90 hover:bg-rose-500 text-white shadow-rose-900/30'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/30'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{isListening ? 'Stop Listening Guard' : 'Start Acoustic Guard'}</span>
                </button>

                <button
                  onClick={() => {
                    const entry = database[0];
                    triggerEmergencyModal(entry, 'MANUAL_TRIGGER', 1.0, 'MANUAL TEST');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Manual SOS</span>
                </button>
              </div>
            </div>

            {/* Right Card: Telemetry & Dispatch Hotlines */}
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-slate-200">GPS & Transit Telemetry</h2>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">±{location.accuracy}m</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1 mb-3">
                  <p className="text-xs font-semibold text-slate-200 truncate">{location.addressSnippet}</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Lat: {location.lat.toFixed(5)} • Lng: {location.lng.toFixed(5)}
                  </p>
                  <p className="text-[11px] text-emerald-400">
                    Estimated Transit Speed: {location.speed ? `${Math.round(location.speed * 3.6)} km/h` : 'Moving in Tuk-Tuk'}
                  </p>
                </div>

                {/* Emergency Hotlines Directory */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 mb-2">Automated Dispatch Hotlines:</h3>
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`tel:${EMERGENCY_HOTLINES.POLICE.number}`}
                      className="p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-blue-500/60 text-center transition-colors group"
                    >
                      <span className="text-base font-bold text-blue-400 block group-hover:scale-105 transition-transform">117</span>
                      <span className="text-[10px] text-slate-400 block truncate">Police</span>
                    </a>
                    <a
                      href={`tel:${EMERGENCY_HOTLINES.FIRE.number}`}
                      className="p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-amber-500/60 text-center transition-colors group"
                    >
                      <span className="text-base font-bold text-amber-400 block group-hover:scale-105 transition-transform">118</span>
                      <span className="text-[10px] text-slate-400 block truncate">Fire</span>
                    </a>
                    <a
                      href={`tel:${EMERGENCY_HOTLINES.AMBULANCE.number}`}
                      className="p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-rose-500/60 text-center transition-colors group"
                    >
                      <span className="text-base font-bold text-rose-400 block group-hover:scale-105 transition-transform">119</span>
                      <span className="text-[10px] text-slate-400 block truncate">Ambulance</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Dev settings toggle */}
              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={triggerOnAnyWord}
                    onChange={(e) => setTriggerOnAnyWord(e.target.checked)}
                    className="rounded bg-slate-950 border-slate-700 text-emerald-500"
                  />
                  <span>Trigger 5s on any word</span>
                </label>
                <button
                  onClick={() => setSpeechLang(speechLang === 'km-KH' ? 'en-US' : 'km-KH')}
                  className="text-emerald-400 hover:underline font-mono"
                >
                  {speechLang}
                </button>
              </div>
            </div>
          </div>

          {/* Rolling Buffer Decay Timeline */}
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <h3 className="text-xs font-semibold text-slate-400 mb-2 flex items-center justify-between">
              <span>Speech Buffer Stream (Auto-decay in 5s)</span>
              <span className="text-[10px] text-slate-500">{rollingBuffer.length} active tokens</span>
            </h3>
            {rollingBuffer.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {rollingBuffer.map(item => (
                  <span
                    key={item.id}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-khmer text-xs"
                  >
                    "{item.text}"
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No recent speech detected in rolling window.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VOICE SIMULATOR & INGESTION */}
      {activeTab === 'simulator' && (
        <div className="space-y-4">
          {/* Custom injection bar */}
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <h3 className="text-sm font-semibold text-slate-200 mb-2">Inject Custom Spoken Phrase</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={customTestInput}
                onChange={(e) => setCustomTestInput(e.target.value)}
                placeholder="Type any Khmer phrase e.g. ជួយផង! or Romanized 'chooy phong'..."
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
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
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Simulate Speech</span>
              </button>
            </div>
          </div>

          {/* Categorized Test Phrase Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categorizedPhrases.map((cat, idx) => (
              <div key={idx} className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
                <h4 className={`text-xs font-semibold mb-2 ${cat.color}`}>{cat.group}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {cat.items.map((item, itemIdx) => (
                    <button
                      key={itemIdx}
                      onClick={() => injectKhmerPhrase(item.text)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 text-xs font-khmer text-slate-200 hover:text-white transition-all text-left"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PHRASEBOOK */}
      {activeTab === 'lexicon' && (
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search phrases or English..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
              {['ALL', 'Security', 'Medical', 'Fire'].map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${
                    categoryFilter === cat ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[500px] overflow-y-auto space-y-2 pr-1">
            {filteredEntries.map(entry => (
              <div
                key={entry.id}
                className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-khmer font-bold text-emerald-400 text-sm">{entry.khmer}</span>
                    <span className="text-[11px] font-mono text-slate-400">({entry.transliteration})</span>
                  </div>
                  <p className="text-xs text-slate-300">{entry.english}</p>
                  <span className="text-[10px] text-slate-500">{entry.category} • Hotline: {entry.action_hotline}</span>
                </div>
                <button
                  onClick={() => injectKhmerPhrase(entry.khmer)}
                  className="px-3 py-1.5 bg-emerald-600/80 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shrink-0"
                >
                  Test Voice
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

