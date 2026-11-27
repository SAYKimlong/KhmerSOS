/**
 * Phnom Penh Transit SOS - Emergency Core Engine & Types
 */

export interface EmergencyEntry {
  id: string;
  category: 'Security' | 'Medical' | 'Fire/Accident' | string;
  intent: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  khmer: string;
  transliteration: string;
  english: string;
  action_hotline: string;
  action_agency: string;
  keywords: string[];
}

export const EMERGENCY_HOTLINES = {
  POLICE: { number: '117', name: 'National Police (នគរបាលជាតិ)', category: 'Security' },
  AMBULANCE: { number: '119', name: 'SAMU Emergency Ambulance (សង្គ្រោះបន្ទាន់)', category: 'Medical' },
  FIRE: { number: '118', name: 'Fire & Rescue (ពន្លត់អគ្គីភ័យ)', category: 'Fire/Accident' }
};

export const DEFAULT_DATABASE: EmergencyEntry[] = [
  {
    id: "SEC-001",
    category: "Security",
    intent: "Help Request",
    severity: "CRITICAL",
    khmer: "ជួយផង",
    transliteration: "Chooy phong",
    english: "Help me!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ជួយផង", "ជួយ", "chooy phong", "chouy phong", "chooy", "chouy", "help", "help me", "sos", "save me", "save"]
  },
  {
    id: "SEC-002",
    category: "Security",
    intent: "Urgent Assistance",
    severity: "CRITICAL",
    khmer: "ជួយខ្ញុំផង",
    transliteration: "Chooy khnhom phong",
    english: "Please help me!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ជួយខ្ញុំផង", "ជួយខ្ញុំ", "chooy khnhom phong", "chouy khnom phong", "chooy khnom"]
  },
  {
    id: "SEC-003",
    category: "Security",
    intent: "Robbery / Theft",
    severity: "CRITICAL",
    khmer: "ចោរ",
    transliteration: "Chor",
    english: "Thief / Robber!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ចោរ", "chor", "chao", "thief", "robber", "robbery", "steal", "stealing"]
  },
  {
    id: "SEC-004",
    category: "Security",
    intent: "Armed Robbery",
    severity: "CRITICAL",
    khmer: "ចោរប្លន់",
    transliteration: "Chor blon",
    english: "Armed robbery!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ចោរប្លន់", "ប្លន់", "chor blon", "blon", "robbery", "mugging"]
  },
  {
    id: "SEC-005",
    category: "Security",
    intent: "Forced Transit Stop",
    severity: "HIGH",
    khmer: "ឈប់ភ្លាម",
    transliteration: "Chhop phliem",
    english: "Stop immediately! Let me out!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ឈប់ភ្លាម", "ឈប់", "chhop phliem", "chhub phleam", "chhop", "stop", "let me out", "stop here"]
  },
  {
    id: "SEC-006",
    category: "Security",
    intent: "Harassment / Assault",
    severity: "CRITICAL",
    khmer: "កុំប៉ះខ្ញុំ",
    transliteration: "Kom pah khnhom",
    english: "Don't touch me! Stay away!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["កុំប៉ះខ្ញុំ", "កុំប៉ះ", "kom pah khnhom", "kom pah", "don't touch", "dont touch", "stay away", "attack"]
  },
  {
    id: "SEC-007",
    category: "Security",
    intent: "Kidnapping / Abduction",
    severity: "CRITICAL",
    khmer: "ចាប់ជំរិត",
    transliteration: "Chap chomrit",
    english: "Kidnapping / Hostage!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ចាប់ជំរិត", "chap chomrit", "kidnap", "kidnapping", "hostage", "abduction"]
  },
  {
    id: "SEC-008",
    category: "Security",
    intent: "Police Request",
    severity: "HIGH",
    khmer: "ប៉ូលីស",
    transliteration: "Polis",
    english: "Police!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ប៉ូលីស", "នគរបាល", "polis", "police", "nokorbal", "cop", "cops"]
  },
  {
    id: "MED-001",
    category: "Medical",
    intent: "Emergency Medical",
    severity: "CRITICAL",
    khmer: "ពេទ្យបន្ទាន់",
    transliteration: "Peth bantoan",
    english: "Emergency Doctor / Medical Emergency!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ពេទ្យបន្ទាន់", "ពេទ្យ", "peth bantoan", "peth", "pet", "medical", "ambulance", "doctor", "hospital"]
  },
  {
    id: "MED-002",
    category: "Medical",
    intent: "Ambulance Request",
    severity: "CRITICAL",
    khmer: "ឡានពេទ្យ",
    transliteration: "Lan peth",
    english: "Call an ambulance!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ឡានពេទ្យ", "lan peth", "lan pet", "ambulance", "call ambulance"]
  },
  {
    id: "MED-003",
    category: "Medical",
    intent: "Life Rescue",
    severity: "CRITICAL",
    khmer: "ជួយសង្គ្រោះ",
    transliteration: "Chooy songkrouh",
    english: "Rescue / Save lives!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ជួយសង្គ្រោះ", "សង្គ្រោះ", "chooy songkrouh", "songkrouh", "rescue", "save life"]
  },
  {
    id: "MED-004",
    category: "Medical",
    intent: "Unconscious Passenger",
    severity: "HIGH",
    khmer: "សន្លប់",
    transliteration: "Sanlob",
    english: "Unconscious / Fainted!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["សន្លប់", "sanlob", "fainted", "unconscious", "collapse", "passed out"]
  },
  {
    id: "MED-005",
    category: "Medical",
    intent: "Severe Bleeding",
    severity: "CRITICAL",
    khmer: "ហូរឈាម",
    transliteration: "Hor cheam",
    english: "Severe bleeding!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ហូរឈាម", "ឈាម", "hor cheam", "cheam", "bleeding", "blood"]
  },
  {
    id: "FIRE-001",
    category: "Fire/Accident",
    intent: "Fire Outbreak",
    severity: "CRITICAL",
    khmer: "ភ្លើងឆេះ",
    transliteration: "Phleung cheh",
    english: "Fire burning!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ភ្លើងឆេះ", "ភ្លើង", "ឆេះ", "phleung cheh", "phleung", "fire", "smoke", "burning"]
  },
  {
    id: "FIRE-002",
    category: "Fire/Accident",
    intent: "Traffic Collision",
    severity: "CRITICAL",
    khmer: "បុកឡាន",
    transliteration: "Bok lan",
    english: "Car crash / Traffic accident!",
    action_hotline: "118",
    action_agency: "Fire & Rescue / Police (118/117)",
    keywords: ["បុកឡាន", "បុក", "bok lan", "accident", "crash", "car crash", "collision"]
  },
  {
    id: "FIRE-003",
    category: "Fire/Accident",
    intent: "Vehicle Rollover",
    severity: "CRITICAL",
    khmer: "ក្រឡាប់ឡាន",
    transliteration: "Krolap lan",
    english: "Vehicle rolled over / trapped!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ក្រឡាប់ឡាន", "krolap lan", "rollover", "overturn", "trapped"]
  },
  {
    id: "FIRE-004",
    category: "Fire/Accident",
    intent: "Explosion",
    severity: "CRITICAL",
    khmer: "ផ្ទុះ",
    transliteration: "Phtuh",
    english: "Explosion / Gas leak!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ផ្ទុះ", "phtuh", "explosion", "explode", "gas leak", "blast"]
  },
  {
    id: "GEN-001",
    category: "General SOS",
    intent: "General Distress Outcry",
    severity: "CRITICAL",
    khmer: "គ្រោះអាសន្ន",
    transliteration: "Kruoh ason",
    english: "Emergency / Immediate danger!",
    action_hotline: "117",
    action_agency: "Phnom Penh Joint Emergency Dispatch (117)",
    keywords: ["គ្រោះអាសន្ន", "អាសន្ន", "គ្រោះថ្នាក់", "emergency", "danger", "urgent", "sos", "mayday"]
  }
];

export function createInstantSpeechEmergencyEntry(detectedWord: string): EmergencyEntry {
  return {
    id: `SPEECH-${Date.now().toString(36).toUpperCase()}`,
    category: 'Security',
    intent: 'Detected Spoken Word Alarm',
    severity: 'CRITICAL',
    khmer: detectedWord,
    transliteration: detectedWord,
    english: `Spoken word detected: "${detectedWord}"`,
    action_hotline: '117',
    action_agency: 'National Police Hotline (117)',
    keywords: [detectedWord.toLowerCase()]
  };
}

export function normalizeText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[។៕ៗ៛.,\/#!$%\^&\*;:{}=\-_`~()?"'<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface MatchResult {
  matchedEntry: EmergencyEntry;
  confidence: number;
  matchType: 'KHMER_EXACT' | 'TRANSLITERATION' | 'KEYWORD';
  matchedText: string;
}

export function matchEmergencyIntent(
  rawText: string,
  database: EmergencyEntry[] = DEFAULT_DATABASE
): MatchResult | null {
  if (!rawText || !rawText.trim()) return null;
  const normalized = normalizeText(rawText);
  const compactNormalized = normalized.replace(/\s+/g, '');

  for (const entry of database) {
    const khmerClean = normalizeText(entry.khmer);
    const compactKhmer = khmerClean.replace(/\s+/g, '');

    // 1. Direct Khmer check
    if (
      normalized.includes(khmerClean) ||
      compactNormalized.includes(compactKhmer) ||
      rawText.includes(entry.khmer)
    ) {
      return {
        matchedEntry: entry,
        confidence: 0.98,
        matchType: 'KHMER_EXACT',
        matchedText: entry.khmer
      };
    }

    // 2. Transliteration check
    if (entry.transliteration) {
      const transClean = normalizeText(entry.transliteration);
      if (normalized.includes(transClean)) {
        return {
          matchedEntry: entry,
          confidence: 0.90,
          matchType: 'TRANSLITERATION',
          matchedText: entry.transliteration
        };
      }
    }

    // 3. Keywords check
    if (Array.isArray(entry.keywords)) {
      for (const kw of entry.keywords) {
        const kwClean = normalizeText(kw);
        if (normalized.includes(kwClean) || compactNormalized.includes(kwClean.replace(/\s+/g, ''))) {
          return {
            matchedEntry: entry,
            confidence: 0.85,
            matchType: 'KEYWORD',
            matchedText: kw
          };
        }
      }
    }
  }

  return null;
}

/**
 * Web Audio Alarm Synthesizer for countdown audio alert
 */
export class AudioAlarmPlayer {
  private audioCtx: AudioContext | null = null;
  private intervalId: number | null = null;
  public isPlaying = false;

  private init() {
    if (typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  startAlarm() {
    try {
      this.init();
      if (!this.audioCtx) return;
      this.stopAlarm();

      this.isPlaying = true;
      let toneHigh = true;

      const playChirp = () => {
        if (!this.isPlaying || !this.audioCtx) return;
        try {
          const now = this.audioCtx.currentTime;
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();

          osc.type = 'square';
          osc.frequency.setValueAtTime(toneHigh ? 960 : 720, now);
          toneHigh = !toneHigh;

          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

          osc.connect(gain);
          gain.connect(this.audioCtx.destination);

          osc.start(now);
          osc.stop(now + 0.25);
        } catch (_) {}
      };

      playChirp();
      this.intervalId = window.setInterval(playChirp, 320);
    } catch (e) {
      console.warn('Audio alarm notice:', e);
    }
  }

  stopAlarm() {
    this.isPlaying = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
