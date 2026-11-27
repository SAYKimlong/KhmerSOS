import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  Shield,
  ShieldAlert,
  Mic,
  MicOff,
  Navigation,
  Compass,
  MapPin,
  Volume2,
  VolumeX,
  Eye,
  Sliders,
  AlertTriangle,
  Play,
  Layers,
  ChevronUp,
  ChevronDown,
  LocateFixed,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { SharedViewProps } from '../types.ts';

export const TransitHudView: React.FC<SharedViewProps> = ({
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
  micError
}) => {
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const [exactAddress, setExactAddress] = useState<string>('');
  const [isFollowingUser, setIsFollowingUser] = useState<boolean>(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const pathHistoryRef = useRef<[number, number][]>([]);

  const isListening = appState === 'LISTENING';

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const startLat = location.lat || 11.5564;
    const startLng = location.lng || 104.9282;

    // Create Leaflet map instance
    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: 16,
      zoomControl: false, // We render sleek custom HUD zoom buttons
      attributionControl: true
    });

    // Official OpenStreetMap tile layer (100% Free, Zero API Key required)
    // Styled into a dark night HUD theme via CSS inversion filter in index.css
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'hud-dark-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    // Custom pulsing radar marker icon
    const radarIcon = L.divIcon({
      className: 'leaflet-div-icon',
      html: `
        <div class="relative flex items-center justify-center w-12 h-12 -ml-6 -mt-6 pointer-events-none">
          <div class="absolute w-12 h-12 rounded-full bg-emerald-500/20 animate-ping" style="animation-duration: 2.2s;"></div>
          <div class="absolute w-8 h-8 rounded-full bg-emerald-500/30 animate-pulse"></div>
          <div class="w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow-lg shadow-emerald-500/60 flex items-center justify-center">
            <div class="w-1.5 h-1.5 rounded-full bg-slate-950"></div>
          </div>
        </div>
      `,
      iconSize: [0, 0]
    });

    // Add marker
    const marker = L.marker([startLat, startLng], { icon: radarIcon }).addTo(map);
    markerRef.current = marker;

    // Add accuracy circle
    const accuracyCircle = L.circle([startLat, startLng], {
      radius: location.accuracy || 15,
      color: '#10b981',
      fillColor: '#10b981',
      fillOpacity: 0.08,
      weight: 1,
      dashArray: '3, 3'
    }).addTo(map);
    accuracyCircleRef.current = accuracyCircle;

    // Add route breadcrumb polyline
    const polyline = L.polyline([[startLat, startLng]], {
      color: '#10b981',
      weight: 4,
      opacity: 0.85,
      dashArray: '4, 6'
    }).addTo(map);
    routePolylineRef.current = polyline;

    mapInstanceRef.current = map;

    // If user manually drags map, stop auto-following until they click "Recenter"
    map.on('dragstart', () => {
      setIsFollowingUser(false);
    });

    // Invalidate size to ensure tiles render properly after DOM layout
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. React to GPS Coordinate Updates
  useEffect(() => {
    if (!mapInstanceRef.current || !location.lat || !location.lng) return;

    const lat = location.lat;
    const lng = location.lng;

    // Update marker
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }

    // Update accuracy circle
    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setLatLng([lat, lng]);
      accuracyCircleRef.current.setRadius(location.accuracy || 15);
    }

    // Append to path history
    pathHistoryRef.current.push([lat, lng]);
    if (pathHistoryRef.current.length > 200) {
      pathHistoryRef.current.shift();
    }
    if (routePolylineRef.current) {
      routePolylineRef.current.setLatLngs(pathHistoryRef.current);
    }

    // Smoothly pan map if auto-follow is active
    if (isFollowingUser) {
      mapInstanceRef.current.panTo([lat, lng], { animate: true, duration: 1.0 });
    }
  }, [location.lat, location.lng, location.accuracy, isFollowingUser]);

  // 3. Real-Time Reverse Geocoding (Fetch exact street address from OpenStreetMap)
  useEffect(() => {
    if (!location.lat || !location.lng) return;

    const controller = new AbortController();
    const fetchAddress = async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${location.lat}&lon=${location.lng}&zoom=18&addressdetails=1`,
          {
            signal: controller.signal,
            headers: {
              'Accept-Language': 'km,en'
            }
          }
        );
        if (res.ok) {
          const data = await res.json();
          const road = data.address?.road || data.address?.street || data.address?.pedestrian;
          const suburb = data.address?.suburb || data.address?.quarter || data.address?.city_district;
          const city = data.address?.city || data.address?.state || 'Phnom Penh';

          if (road && suburb) {
            setExactAddress(`${road}, ${suburb}, ${city}`);
          } else if (road) {
            setExactAddress(`${road}, ${city}`);
          } else if (data.display_name) {
            setExactAddress(data.display_name.split(',').slice(0, 3).join(', '));
          }
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          // fallback to location.addressSnippet
          setExactAddress(location.addressSnippet);
        }
      }
    };

    const timer = setTimeout(fetchAddress, 800); // Debounce to avoid rate limiting
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [location.lat, location.lng]);

  // Recenter map to user
  const handleRecenter = () => {
    setIsFollowingUser(true);
    if (mapInstanceRef.current && location.lat && location.lng) {
      mapInstanceRef.current.setView([location.lat, location.lng], 16, { animate: true });
    }
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  // Quick simulated phrases for HUD
  const hudTestPhrases = [
    { label: 'ជួយផង (Help)', text: 'ជួយផង' },
    { label: 'ចោរប្លន់ (Robbery)', text: 'ចោរប្លន់' },
    { label: 'ភ្លើងឆេះ (Fire)', text: 'ភ្លើងឆេះហើយ' },
    { label: 'ឡានពេទ្យ (SAMU)', text: 'ហៅឡានពេទ្យ' },
    { label: 'ពូឈប់ឡាន (Stop)', text: 'ពូឈប់ឡានភ្លាម ឱ្យខ្ញុំចុះ' },
    { label: 'បត់ស្តាំ (Control)', text: 'ពូជួយបត់ស្តាំត្រង់ស្តុប' }
  ];

  return (
    <div className="relative w-full h-[calc(100vh-56px)] overflow-hidden bg-slate-950 select-none">
      {/* 1. Real Leaflet Map Container */}
      <div ref={mapContainerRef} className="absolute inset-0 z-0 w-full h-full" />

      {/* 2. Sleek On-Map HUD Controls (Right Side) */}
      <div className="absolute top-20 right-4 z-20 flex flex-col items-end gap-2 text-xs font-mono">
        {/* Recenter Button */}
        <button
          onClick={handleRecenter}
          className={`p-2.5 rounded-xl border backdrop-blur-xl shadow-xl transition-all ${
            isFollowingUser
              ? 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/30'
              : 'bg-slate-900/90 text-slate-300 border-slate-700 hover:text-white hover:bg-slate-800'
          }`}
          title="Recenter Map to Exact GPS Location"
        >
          <LocateFixed className="w-4 h-4" />
        </button>

        {/* Zoom Controls */}
        <div className="flex flex-col rounded-xl bg-slate-900/90 border border-slate-700/80 backdrop-blur-xl shadow-xl overflow-hidden">
          <button
            onClick={handleZoomIn}
            className="p-2.5 text-slate-300 hover:text-white hover:bg-slate-800 border-b border-slate-800 transition-colors"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-2.5 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        {/* Live GPS Telemetry Chip */}
        <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800/90 backdrop-blur-xl shadow-xl text-[11px] text-slate-300 space-y-0.5">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <Compass className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '14s' }} />
            <span>GPS Locked ±{location.accuracy}m</span>
          </div>
          <div className="text-[10px] text-slate-400">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
          </div>
          <div className="text-[10px] text-emerald-300 font-bold">
            {location.speed ? `${Math.round(location.speed * 3.6)} km/h` : 'PassApp / Tuk-Tuk'}
          </div>
        </div>
      </div>

      {/* 3. Floating Top Dynamic Island Pill */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-xl">
        <div className="px-4 py-2.5 rounded-2xl bg-slate-900/85 border border-slate-700/70 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-3 h-3 rounded-full shrink-0 ${
              isListening ? 'bg-emerald-500 animate-ping' : 'bg-slate-600'
            }`} />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white tracking-wide">
                  {isListening ? 'KHMER ACOUSTIC GUARD' : 'GUARD PAUSED'}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                  {audioLevel}% Vol
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate font-khmer">
                {liveTranscript ? (
                  <span className="text-emerald-400 font-medium">"{liveTranscript}"</span>
                ) : (
                  exactAddress || location.addressSnippet
                )}
              </p>
            </div>
          </div>

          {/* Quick controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={toggleListening}
              className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md ${
                isListening
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isListening ? 'Active' : 'Start'}</span>
            </button>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Toggle Alarm Siren"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-rose-400" />}
            </button>

            <button
              onClick={() => setIsStealthMode(true)}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Stealth Mode"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Floating Bottom Cockpit & Emergency Card */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-xl space-y-2">
        {/* Waveform mini-bar */}
        <div className="h-6 w-full rounded-xl bg-slate-950/80 border border-slate-800/80 overflow-hidden px-2 flex items-center backdrop-blur-md">
          <canvas ref={canvasRef as any} width={380} height={24} className="w-full h-full" />
        </div>

        {/* Main Floating Cockpit Card */}
        <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800/90 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div>
              <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
                Target Hotlines (117 / 118 / 119)
              </span>
              <span className="text-xs font-semibold text-slate-200 block truncate max-w-[200px] sm:max-w-xs">
                {exactAddress || location.addressSnippet}
              </span>
            </div>

            {/* Huge Emergency SOS Trigger */}
            <button
              onClick={() => {
                const entry = database[0];
                triggerEmergencyModal(entry, 'HUD_MANUAL_SOS', 1.0, 'MANUAL SOS TRIGGER');
              }}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs tracking-wider shadow-lg shadow-rose-900/50 flex items-center gap-2 border border-rose-400/40 active:scale-95 transition-all shrink-0"
            >
              <AlertTriangle className="w-4 h-4 animate-bounce" />
              <span>SOS TRIGGER (5S)</span>
            </button>
          </div>

          {/* Collapsible Simulation Bar */}
          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <button
              onClick={() => setSimDrawerOpen(!simDrawerOpen)}
              className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Voice Simulators & Dev Tools</span>
              {simDrawerOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
            <span className="text-[10px] font-mono text-emerald-400">
              {rollingBuffer.length} tokens in buffer
            </span>
          </div>

          {/* Drawer content */}
          {simDrawerOpen && (
            <div className="mt-3 pt-2 border-t border-slate-800 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {hudTestPhrases.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => injectKhmerPhrase(item.text)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-xs font-khmer text-slate-200 transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customTestInput}
                  onChange={(e) => setCustomTestInput(e.target.value)}
                  placeholder="Custom phrase e.g. ជួយផង..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-emerald-500"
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
