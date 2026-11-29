/**
 * Phnom Penh Transit SOS - Emergency Passenger Safety Web App
 * Real-time Khmer voice keyword detection, safety interlock countdown,
 * GPS tracking, and hotline emergency dispatcher.
 * 
 * Supports 3 switchable UI design layouts:
 * 1. 'shield'  - Passenger Shield (Minimalist, Focused, Mobile-first)
 * 2. 'command' - Command Center (Segmented Tabs, Linear/Vercel inspired)
 * 3. 'hud'     - Transit HUD (Interactive Vector Map + Dynamic Island)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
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
  EyeOff,
  CheckCircle2,
  XCircle,
  Compass,
  Navigation,
  Clock,
  Send,
  Copy,
  Check,
  RotateCcw,
  Flame,
  HeartPulse,
  Shield,
  Car,
  Info,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sliders,
  Bell,
  Zap,
  Sparkles
} from 'lucide-react';
import {
  DEFAULT_DATABASE,
  EMERGENCY_HOTLINES,
  matchEmergencyIntent,
  normalizeText,
  AudioAlarmPlayer,
  createInstantSpeechEmergencyEntry,
  EmergencyEntry
} from './sos-engine.ts';
import {
  RollingBufferItem,
  GPSLocation,
  DispatchedAlert,
  LayoutVariant,
  SharedViewProps
} from './types.ts';
import { WhisperStream, checkModelServer, ModelEngineState, ModelServerInfo } from './whisper-engine.ts';
import { NavigationBar } from './components/NavigationBar.tsx';
import { PassengerShieldView } from './components/PassengerShieldView.tsx';
import { CommandCenterView } from './components/CommandCenterView.tsx';
import { TransitHudView } from './components/TransitHudView.tsx';

export default function App() {
  // Layout switcher state (persisted in localStorage)
  const [currentLayout, setCurrentLayout] = useState<LayoutVariant>(() => {
    try {
      const saved = localStorage.getItem('khmer_sos_layout');
      if (saved === 'shield' || saved === 'command' || saved === 'hud') {
        return saved;
      }
    } catch (_) {}
    return 'shield';
  });

  const handleSelectLayout = (layout: LayoutVariant) => {
    setCurrentLayout(layout);
    try {
      localStorage.setItem('khmer_sos_layout', layout);
    } catch (_) {}
  };

  // Theme & View state
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [isStealthMode, setIsStealthMode] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Engine state: 'IDLE' | 'LISTENING' | 'COUNTDOWN' | 'DISPATCHED' | 'CANCELLED'
  const [appState, setAppState] = useState<'IDLE' | 'LISTENING' | 'COUNTDOWN' | 'DISPATCHED' | 'CANCELLED'>('IDLE');
  const appStateRef = useRef<'IDLE' | 'LISTENING' | 'COUNTDOWN' | 'DISPATCHED' | 'CANCELLED'>('IDLE');

  // Real-time synchronous state updater to prevent stale closures
  const updateAppState = (state: 'IDLE' | 'LISTENING' | 'COUNTDOWN' | 'DISPATCHED' | 'CANCELLED') => {
    appStateRef.current = state;
    setAppState(state);
  };

  // Immediate 5-second alarm window on ANY detected spoken word (disabled by default to prevent false alarms)
  const [triggerOnAnyWord, setTriggerOnAnyWord] = useState<boolean>(false);
  const triggerOnAnyWordRef = useRef<boolean>(false);

  // Speech language ('km-KH' or 'en-US')
  const [speechLang, setSpeechLang] = useState<string>('km-KH');
  const speechLangRef = useRef<string>('km-KH');

  // Audio sound setting ref
  const soundEnabledRef = useRef<boolean>(true);

  // Microphone & Speech state
  const [micActive, setMicActive] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [rollingBuffer, setRollingBuffer] = useState<RollingBufferItem[]>([]);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  // Speech engine: 'model' = our fine-tuned Whisper (server/asr_server.py), 'browser' = Web Speech API
  const [speechEngine, setSpeechEngine] = useState<'model' | 'browser'>('model');
  const speechEngineRef = useRef<'model' | 'browser'>('model');
  const [modelServer, setModelServer] = useState<ModelServerInfo>({ ok: false });
  const [modelState, setModelState] = useState<ModelEngineState | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  const [modelLatencyMs, setModelLatencyMs] = useState<number | null>(null);
  const whisperRef = useRef<WhisperStream | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Emergency & Countdown state
  const [currentEmergency, setCurrentEmergency] = useState<{
    entry: EmergencyEntry;
    matchType: string;
    confidence: number;
    rawText: string;
  } | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(5);
  const [dispatchedAlert, setDispatchedAlert] = useState<DispatchedAlert | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [customTestInput, setCustomTestInput] = useState<string>('');

  // Location state
  const [location, setLocation] = useState<GPSLocation>({
    lat: 11.5564,
    lng: 104.9282,
    accuracy: 12,
    speed: 18.5,
    timestamp: Date.now(),
    addressSnippet: 'Daun Penh / Wat Phnom Area (Phnom Penh)',
    isReal: false
  });

  // Refs for audio & timers
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const alarmPlayerRef = useRef<AudioAlarmPlayer>(new AudioAlarmPlayer());
  const geoWatchRef = useRef<number | null>(null);

  // Synchronize refs with state changes
  useEffect(() => {
    triggerOnAnyWordRef.current = triggerOnAnyWord;
  }, [triggerOnAnyWord]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Keep checking for the model server (every 4 s). Our model stays the preferred engine unless the user
  // picks "Browser": if the server starts after the page was opened, the app switches to it automatically.
  const preferBrowserRef = useRef<boolean>(false);
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const info = await checkModelServer();
      if (!alive) return;
      setModelServer(prev => (prev.ok === info.ok && prev.device === info.device ? prev : info));
      if (info.ok && !preferBrowserRef.current && speechEngineRef.current === 'browser') {
        setModelError(null);
        speechEngineRef.current = 'model';
        setSpeechEngine('model');
        if (appStateRef.current === 'LISTENING' && audioContextRef.current) {
          try { recognitionRef.current?.stop(); } catch (_) { }
          recognitionRef.current = null;
          startModelEngine();
        }
      }
    };
    poll();
    const timer = setInterval(poll, 4000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    speechLangRef.current = speechLang;
    if (appStateRef.current === 'LISTENING' && recognitionRef.current && speechEngineRef.current === 'browser') {
      try {
        recognitionRef.current.stop();
      } catch (_) { }
      setTimeout(() => {
        if (appStateRef.current === 'LISTENING') {
          startSpeechEngine(speechLang);
        }
      }, 200);
    }
  }, [speechLang]);

  // Approximate neighborhood lookup for Phnom Penh
  const getPhnomPenhNeighborhood = (lat: number, lng: number): string => {
    if (lat > 11.56 && lng > 104.92) return 'Daun Penh / Riverside (Phnom Penh)';
    if (lat < 11.55 && lng > 104.92) return 'BKK1 / Tonle Bassac (Phnom Penh)';
    if (lat < 11.54 && lng < 104.91) return 'Toul Tum Poung / Russian Market';
    if (lat > 11.57 && lng < 104.90) return 'Toul Kork District (Phnom Penh)';
    return 'Phnom Penh Urban Transit Corridor';
  };

  // 1. Geolocation Initialization
  useEffect(() => {
    if ('geolocation' in navigator) {
      const handlePos = (pos: GeolocationPosition) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocation({
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
          accuracy: Math.round(pos.coords.accuracy),
          speed: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : null,
          timestamp: pos.timestamp,
          addressSnippet: getPhnomPenhNeighborhood(lat, lng),
          isReal: true
        });
      };

      navigator.geolocation.getCurrentPosition(
        handlePos,
        (err) => console.log('Location request note:', err.message),
        { enableHighAccuracy: true, timeout: 8000 }
      );

      geoWatchRef.current = navigator.geolocation.watchPosition(
        handlePos,
        () => { },
        { enableHighAccuracy: true, maximumAge: 3000 }
      );
    }

    return () => {
      if (geoWatchRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(geoWatchRef.current);
      }
    };
  }, []);

  // 2. Rolling Buffer Decay Effect (cleans items older than 5s)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setRollingBuffer(prev => prev.filter(item => now - item.timestamp < 5000));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // 3. Audio Visualizer Canvas Loop
  const drawWaveform = useCallback(() => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);

    let sum = 0;
    for (let i = 0; i < bufferLength; i++) {
      sum += dataArray[i];
    }
    const avg = sum / bufferLength;
    setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const barWidth = (width / bufferLength) * 2.5;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (dataArray[i] / 255) * (height * 0.85);

      if (appState === 'COUNTDOWN') {
        ctx.fillStyle = `rgb(239, 68, 68)`;
      } else {
        const r = Math.min(255, 16 + (dataArray[i] * 1.2));
        const g = Math.min(255, 185 + (dataArray[i] * 0.3));
        const b = 129;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
      }

      ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);
      x += barWidth;
    }

    animationFrameRef.current = requestAnimationFrame(drawWaveform);
  }, [appState]);

  // 4. Start Microphone & Web Audio
  const startAudioCapture = async (): Promise<boolean> => {
    try {
      setMicError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        audioSourceRef.current = source;
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;
        drawWaveform();
      }

      setMicActive(true);
      return true;
    } catch (err: any) {
      console.warn('Microphone permission notice:', err);
      setMicError('Microphone permission required for speech recognition. You can still test with simulated voice buttons!');
      setMicActive(false);
      return false;
    }
  };

  // 5. Speech Recognition Initiation
  const startSpeechEngine = (langToUse?: string) => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (_) { }
        recognitionRef.current = null;
      }

      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = langToUse || speechLangRef.current || 'km-KH';

      rec.onresult = (e: any) => {
        let transcript = '';
        for (let i = e.resultIndex; i < e.results.length; ++i) {
          transcript += e.results[i][0].transcript;
        }
        const clean = transcript.trim();
        if (clean) {
          processTranscriptInput(clean);
        }
      };

      rec.onerror = (e: any) => {
        if (e.error !== 'no-speech') {
          console.warn('Speech recognition warning:', e.error);
        }
      };

      rec.onend = () => {
        if (appStateRef.current === 'LISTENING') {
          try {
            rec.start();
          } catch (_) { }
        }
      };

      rec.start();
      recognitionRef.current = rec;
    } catch (err) {
      console.warn('Speech engine start notice:', err);
    }
  };

  // 5b. Our fine-tuned Whisper model: phrases go to server/asr_server.py, text comes back
  const startModelEngine = (): boolean => {
    if (!audioContextRef.current || !audioSourceRef.current) return false;
    whisperRef.current?.stop();
    setModelError(null);
    const stream = new WhisperStream(
      audioContextRef.current,
      audioSourceRef.current,
      (text, ms) => {
        setModelLatencyMs(ms);
        processTranscriptInput(text);
      },
      state => setModelState(state),
      message => setModelError(message)
    );
    stream.start();
    whisperRef.current = stream;
    return true;
  };

  const stopModelEngine = () => {
    whisperRef.current?.stop();
    whisperRef.current = null;
    setModelState(null);
  };

  // Switch between our model and the browser's speech recognition
  const chooseSpeechEngine = async (engine: 'model' | 'browser') => {
    if (engine === 'model') {
      const info = await checkModelServer();
      setModelServer(info);
      if (!info.ok) {
        setModelError('Model server is not running. Start it with: python server/asr_server.py');
        return;
      }
    }
    preferBrowserRef.current = engine === 'browser';
    setModelError(null);
    speechEngineRef.current = engine;
    setSpeechEngine(engine);
    if (appStateRef.current === 'LISTENING') {
      // restart listening with the chosen engine
      if (engine === 'model') {
        try { recognitionRef.current?.stop(); } catch (_) { }
        recognitionRef.current = null;
        startModelEngine();
      } else {
        stopModelEngine();
        startSpeechEngine();
      }
    }
  };

  // Stop everything
  const stopAllAudio = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    alarmPlayerRef.current.stopAlarm();
    stopModelEngine();
    audioSourceRef.current = null;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) { }
      recognitionRef.current = null;
    }

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch (_) { }
      audioContextRef.current = null;
    }

    setMicActive(false);
    updateAppState('IDLE');
    setLiveTranscript('');
  };

  // Toggle Listening
  const toggleListening = async () => {
    if (appStateRef.current === 'LISTENING') {
      stopAllAudio();
    } else {
      updateAppState('LISTENING');
      const micOk = await startAudioCapture();
      if (speechEngineRef.current === 'model') {
        const info = await checkModelServer();
        setModelServer(info);
        if (info.ok && micOk && startModelEngine()) return;
        // Model server not running: fall back to the browser's speech recognition
        setModelError('Model server not running: using the browser speech recognition for now (Chrome/Edge only, not Brave). Start the server with: python server/asr_server.py and the app will switch to it automatically.');
        speechEngineRef.current = 'browser';
        setSpeechEngine('browser');
      }
      startSpeechEngine();
    }
  };

  // Process incoming speech text through rolling buffer and dictionary matcher
  const processTranscriptInput = useCallback((rawText: string) => {
    if (!rawText || !rawText.trim()) return;
    const cleanText = rawText.trim();
    setLiveTranscript(cleanText);

    if (appStateRef.current !== 'LISTENING') return;

    const now = Date.now();
    const newItem: RollingBufferItem = {
      id: `${now}-${Math.random().toString(36).substring(2, 6)}`,
      text: cleanText,
      timestamp: now
    };

    setRollingBuffer(prev => {
      const updated = [...prev, newItem];
      const cutoff = now - 5000;
      return updated.filter(item => item.timestamp >= cutoff);
    });

    const match = matchEmergencyIntent(cleanText, DEFAULT_DATABASE);
    if (match) {
      triggerEmergencyModal(match.matchedEntry, match.matchType, match.confidence, cleanText);
      return;
    }

    if (triggerOnAnyWordRef.current) {
      const wordEntry = createInstantSpeechEmergencyEntry(cleanText);
      triggerEmergencyModal(wordEntry, 'SPOKEN_WORD_DETECTED', 0.98, cleanText);
    }
  }, []);

  // Trigger Emergency Countdown Interlock (5-Second Alarm Window)
  const triggerEmergencyModal = (
    entry: EmergencyEntry,
    matchType: string,
    confidence: number,
    rawText: string
  ) => {
    if (appStateRef.current === 'COUNTDOWN' || appStateRef.current === 'DISPATCHED') return;

    setCurrentEmergency({ entry, matchType, confidence, rawText });
    setCountdownSeconds(5);
    updateAppState('COUNTDOWN');

    if (soundEnabledRef.current) {
      alarmPlayerRef.current.startAlarm();
    }

    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }

    let timeLeft = 5;
    countdownTimerRef.current = window.setInterval(() => {
      timeLeft -= 1;
      setCountdownSeconds(timeLeft);

      if (timeLeft <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        alarmPlayerRef.current.stopAlarm();
        executeDispatch(entry, rawText);
      }
    }, 1000);
  };

  const skipCountdownAndDispatchNow = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    alarmPlayerRef.current.stopAlarm();
    if (currentEmergency) {
      executeDispatch(currentEmergency.entry, currentEmergency.rawText);
    }
  };

  const cancelCountdown = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    alarmPlayerRef.current.stopAlarm();

    updateAppState('CANCELLED');
    setCurrentEmergency(null);
    setRollingBuffer([]);
    setLiveTranscript('');

    setTimeout(() => {
      if (appStateRef.current === 'CANCELLED') {
        updateAppState('LISTENING');
      }
    }, 1500);
  };

  const executeDispatch = (entry: EmergencyEntry, rawText: string) => {
    alarmPlayerRef.current.stopAlarm();
    const alert: DispatchedAlert = {
      alertId: `SOS-PP-${Date.now().toString(36).toUpperCase()}`,
      matchedEntry: entry,
      triggeredAt: Date.now() - 5000,
      dispatchedAt: Date.now(),
      location: { ...location },
      transcriptionSnapshot: rawText
    };

    setDispatchedAlert(alert);
    updateAppState('DISPATCHED');
  };

  const resetApp = () => {
    stopModelEngine();
    setDispatchedAlert(null);
    setCurrentEmergency(null);
    setRollingBuffer([]);
    setLiveTranscript('');
    updateAppState('IDLE');
  };

  const copyEmergencyData = () => {
    if (!dispatchedAlert) return;
    const text = `[EMERGENCY SOS] Urgent help needed in Phnom Penh! Keyword: "${dispatchedAlert.matchedEntry.khmer}" (${dispatchedAlert.matchedEntry.english}). Live coordinates: https://maps.google.com/?q=${dispatchedAlert.location.lat},${dispatchedAlert.location.lng} (Accuracy: ±${dispatchedAlert.location.accuracy}m). Sector: ${dispatchedAlert.location.addressSnippet}`;
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const injectKhmerPhrase = (phrase: string) => {
    if (appStateRef.current !== 'LISTENING') {
      updateAppState('LISTENING');
    }
    setTimeout(() => {
      processTranscriptInput(phrase);
    }, 100);
  };

  // STEALTH MODE: Transit Safe Disguise Screen (looks like a minimalist taxi meter / clock)
  if (isStealthMode) {
    return (
      <div
        id="stealth-mode-container"
        className="fixed inset-0 bg-black text-emerald-500 font-mono flex flex-col justify-between p-6 select-none z-50 cursor-pointer"
        onClick={() => setIsStealthMode(false)}
      >
        <div className="flex justify-between items-center text-xs text-emerald-700">
          <span>TAXIMETER KH-PP #8849</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            FARE ACTIVE (TAP ANYWHERE TO EXIT)
          </span>
        </div>

        <div className="text-center my-auto space-y-4">
          <div className="text-7xl font-bold tracking-tight text-emerald-400">
            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-2xl text-emerald-600">
            KHR 14,500 <span className="text-sm">($3.60)</span>
          </div>
          <div className="text-xs text-emerald-800">
            Dist: 4.2 km • Speed: {location.speed ? `${Math.round(location.speed * 3.6)} km/h` : '18 km/h'}
          </div>
        </div>

        <div className="text-center text-[11px] text-emerald-800">
          Background Acoustic Guard Listening for Distress Shouts...
        </div>
      </div>
    );
  }

  // Shared props passed to whichever view layout is currently active
  const sharedViewProps: SharedViewProps = {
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
    isStealthMode,
    setIsStealthMode,
    database: DEFAULT_DATABASE,
    micError,
    speechSupported
  };

  return (
    <div className={`min-h-screen flex flex-col font-sans ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-900 text-slate-100'} transition-colors duration-200`}>
      {/* Top Main Navigation Bar */}
      <NavigationBar
        currentLayout={currentLayout}
        onSelectLayout={handleSelectLayout}
        isListening={appState === 'LISTENING'}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(!soundEnabled)}
        onEnterStealth={() => setIsStealthMode(true)}
        location={location}
        isDarkMode={isDarkMode}
      />

      {/* Speech engine bar: our fine-tuned model vs. the browser's speech recognition */}
      <div className="px-4 py-2 border-b border-slate-800 bg-slate-950/80 text-xs flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-slate-400">Speech engine:</span>
        <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden">
          <button
            onClick={() => chooseSpeechEngine('model')}
            className={`px-2.5 py-1 ${speechEngine === 'model' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
            title="Our Whisper model fine-tuned with LoRA + replay (runs in server/asr_server.py)"
          >
            KhmerSOS model
          </button>
          <button
            onClick={() => chooseSpeechEngine('browser')}
            className={`px-2.5 py-1 ${speechEngine === 'browser' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
            title="The browser's built-in Web Speech API (Google; not available in Brave)"
          >
            Browser
          </button>
        </div>
        {speechEngine === 'model' ? (
          <span className="text-slate-400">
            <span className={modelServer.ok ? 'text-emerald-400' : 'text-amber-400'}>
              {modelServer.ok ? `● server online (${modelServer.device})` : '● server offline'}
            </span>
            {appState === 'LISTENING' && modelState && (
              <span className="ml-2">
                {modelState === 'waiting' && 'listening…'}
                {modelState === 'hearing' && <span className="text-emerald-300">hearing speech…</span>}
                {modelState === 'transcribing' && <span className="text-sky-300">transcribing…</span>}
              </span>
            )}
            {modelLatencyMs !== null && <span className="ml-2">last phrase: {modelLatencyMs} ms</span>}
          </span>
        ) : (
          <span className="text-slate-500">Web Speech API ({speechLang})</span>
        )}
        {modelError && <span className="text-amber-400 w-full sm:w-auto">{modelError}</span>}
      </div>

      {/* Render Active Layout View */}
      <div className="flex-1">
        {currentLayout === 'shield' && <PassengerShieldView {...sharedViewProps} />}
        {currentLayout === 'command' && <CommandCenterView {...sharedViewProps} />}
        {currentLayout === 'hud' && <TransitHudView {...sharedViewProps} />}
      </div>

      {/* EMERGENCY OVERRIDE MODAL (5-Second Interlock for False-Positive Prevention) */}
      {appState === 'COUNTDOWN' && currentEmergency && (
        <div
          id="emergency-override-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-red-950/85 backdrop-blur-md animate-flash-screen"
        >
          <div className="w-full max-w-lg bg-slate-950 border-2 border-red-500 rounded-3xl p-6 shadow-2xl text-center relative overflow-hidden animate-sos-pulse">
            {/* Pulsing Warning Banner */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-black tracking-widest uppercase mb-2">
              <AlertTriangle className="w-4 h-4 animate-bounce" />
              5-SECOND ALARM WINDOW • បង្អួចរោទិ៍អាសន្ន ៥ វិនាទី
            </div>

            {/* Siren Audio Status Chip */}
            <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold text-amber-300 bg-amber-950/60 border border-amber-600/40 px-3 py-1 rounded-full max-w-xs mx-auto mb-2">
              <Bell className="w-3.5 h-3.5 text-amber-400 animate-bounce" />
              <span>{soundEnabled ? 'LOUD SIREN BEEPING (320ms Pulsed)' : 'SILENT MODE (Sound Muted)'}</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Emergency Alarm Interlock
            </h2>
            <p className="text-xs sm:text-sm text-red-200 mt-1 max-w-sm mx-auto">
              Speech trigger detected. You have 5 seconds to cancel if this is accidental. Full dispatch initiates when timer expires.
            </p>

            {/* Matched Phrase Card */}
            <div className="my-3 p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-left">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-red-400">
                    Detected Voice Trigger ({currentEmergency.entry.category})
                  </span>
                  <div className="text-2xl font-black text-white mt-0.5 font-khmer">
                    {currentEmergency.entry.khmer}
                  </div>
                  <div className="text-xs text-red-200 italic mt-0.5">
                    "{currentEmergency.entry.transliteration}" — {currentEmergency.entry.english}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <span className="text-xs px-2.5 py-1 rounded bg-red-600 text-white font-bold">
                    CALLS {currentEmergency.entry.action_hotline}
                  </span>
                  <div className="text-[10px] text-red-300 mt-1">
                    Conf: {Math.round(currentEmergency.confidence * 100)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Circular Countdown Timer */}
            <div className="relative w-36 h-36 mx-auto my-2 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r="60"
                  stroke="rgba(239, 68, 68, 0.2)"
                  strokeWidth="8"
                  fill="transparent"
                />
                <circle
                  cx="72"
                  cy="72"
                  r="60"
                  stroke="#ef4444"
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray="377"
                  strokeDashoffset={377 - (377 * countdownSeconds) / 5}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <span className="text-5xl font-black font-mono tracking-tighter">
                  {countdownSeconds}
                </span>
                <span className="text-[10px] font-bold tracking-wider uppercase text-red-400">
                  Seconds
                </span>
              </div>
            </div>

            {/* Dual Action Controls: Cancel vs Instant Dispatch */}
            <div className="mt-3 space-y-2">
              <button
                id="btn-cancel-emergency-override"
                onClick={cancelCountdown}
                className="w-full py-3.5 px-6 rounded-2xl bg-white hover:bg-slate-100 text-slate-950 font-black text-sm sm:text-base shadow-xl transform active:scale-95 transition flex items-center justify-center gap-2"
              >
                <XCircle className="w-5 h-5 text-red-600" />
                CANCEL ALARM / FALSE ALARM (បោះបង់)
              </button>

              <button
                id="btn-dispatch-now"
                onClick={skipCountdownAndDispatchNow}
                className="w-full py-2.5 px-4 rounded-xl bg-red-800/80 hover:bg-red-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 border border-red-600/50"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                DISPATCH IMMEDIATELY (SKIP 5S WINDOW)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISPATCHED PROTOCOL SCREEN (Once 5s Countdown Finishes) */}
      {appState === 'DISPATCHED' && dispatchedAlert && (
        <div
          id="dispatched-alert-screen"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/95 backdrop-blur-lg overflow-y-auto"
        >
          <div className="w-full max-w-lg bg-slate-900 border border-red-500/60 rounded-3xl p-6 shadow-2xl my-auto">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
              <div className="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center shadow-lg">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 font-mono font-bold">
                  {dispatchedAlert.alertId}
                </span>
                <h2 className="text-xl font-bold text-white mt-0.5">
                  Emergency Alert Dispatched!
                </h2>
                <p className="text-xs text-slate-400">
                  Hotline call protocol & telemetry broadcast ready.
                </p>
              </div>
            </div>

            {/* Alert Summary Box */}
            <div className="my-4 space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Incident Category:</span>
                  <span className="font-bold text-red-400">{dispatchedAlert.matchedEntry.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Spoken Keyword:</span>
                  <span className="font-bold text-white">
                    {dispatchedAlert.matchedEntry.khmer} ({dispatchedAlert.matchedEntry.english})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Designated Agency:</span>
                  <span className="font-semibold text-slate-200">{dispatchedAlert.matchedEntry.action_agency}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Sector:</span>
                  <span className="font-semibold text-slate-200">{dispatchedAlert.location.addressSnippet}</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-400">GPS Coordinates:</span>
                  <span className="text-emerald-400">
                    {dispatchedAlert.location.lat}, {dispatchedAlert.location.lng}
                  </span>
                </div>
              </div>

              {/* Direct Emergency Call */}
              <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/60 text-center">
                <div className="text-xs text-red-300 font-semibold mb-2">
                  CLICK TO CONNECT DIRECT EMERGENCY VOICE CALL:
                </div>
                <a
                  id="btn-dial-hotline-now"
                  href={`tel:${dispatchedAlert.matchedEntry.action_hotline}`}
                  className="w-full py-3.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-base shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <PhoneCall className="w-5 h-5" />
                  DIAL HOTLINE {dispatchedAlert.matchedEntry.action_hotline} NOW
                </a>
              </div>

              {/* Emergency SMS / Copy Broadcast */}
              <div className="flex gap-2">
                <button
                  id="btn-copy-sos-data"
                  onClick={copyEmergencyData}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-slate-700"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'Copied Coordinates!' : 'Copy Emergency SMS text'}
                </button>
                <a
                  id="btn-sms-hotline"
                  href={`sms:?body=${encodeURIComponent(
                    `[SOS PHNOM PENH] Emergency trigger in transit: ${dispatchedAlert.matchedEntry.khmer} (${dispatchedAlert.matchedEntry.english}). GPS Location: https://maps.google.com/?q=${dispatchedAlert.location.lat},${dispatchedAlert.location.lng}`
                  )}`}
                  className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-slate-700"
                >
                  <Send className="w-4 h-4 text-sky-400" />
                  Send SMS
                </a>
              </div>
            </div>

            {/* Return to Dashboard */}
            <div className="border-t border-slate-800 pt-4 flex justify-end">
              <button
                id="btn-reset-to-monitoring"
                onClick={resetApp}
                className="py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-2 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset & Return to Standby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
