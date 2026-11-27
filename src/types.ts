import type React from 'react';
import { EmergencyEntry } from './sos-engine.ts';

export interface RollingBufferItem {
  id: string;
  text: string;
  timestamp: number;
}

export interface GPSLocation {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number | null;
  timestamp: number;
  addressSnippet: string;
  isReal: boolean;
}

export interface DispatchedAlert {
  alertId: string;
  matchedEntry: EmergencyEntry;
  triggeredAt: number;
  dispatchedAt: number;
  location: GPSLocation;
  transcriptionSnapshot: string;
}

export type LayoutVariant = 'shield' | 'command' | 'hud';

export interface SharedViewProps {
  appState: 'IDLE' | 'LISTENING' | 'COUNTDOWN' | 'DISPATCHED' | 'CANCELLED';
  toggleListening: () => Promise<void>;
  micActive: boolean;
  audioLevel: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  liveTranscript: string;
  rollingBuffer: RollingBufferItem[];
  location: GPSLocation;
  triggerOnAnyWord: boolean;
  setTriggerOnAnyWord: (val: boolean) => void;
  speechLang: string;
  setSpeechLang: (lang: string) => void;
  injectKhmerPhrase: (phrase: string) => void;
  customTestInput: string;
  setCustomTestInput: (val: string) => void;
  triggerEmergencyModal: (entry: EmergencyEntry, matchType: string, confidence: number, text: string) => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  isStealthMode: boolean;
  setIsStealthMode: (val: boolean) => void;
  database: EmergencyEntry[];
  micError: string | null;
  speechSupported: boolean;
}
