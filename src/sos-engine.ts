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
  /** Generic distress cry (e.g. ជួយផង): raises the alarm, but a more specific match decides the hotline. */
  generic?: boolean;
}

export const EMERGENCY_HOTLINES = {
  POLICE: { number: '117', name: 'National Police (នគរបាលជាតិ)', category: 'Security' },
  AMBULANCE: { number: '119', name: 'SAMU Emergency Ambulance (សង្គ្រោះបន្ទាន់)', category: 'Medical' },
  FIRE: { number: '118', name: 'Fire & Rescue (ពន្លត់អគ្គីភ័យ)', category: 'Fire/Accident' }
};

/**
 * Emergency phrase database.
 *
 * Matching rules (see matchEmergencyIntent):
 *  - Keywords are multi-word PHRASES, not single common words. Words like ជួយ (help/please),
 *    ឈប់ (stop), ភ្លើង (fire/light), ពេទ្យ (doctor) and ប៉ូលីស (police) appear constantly in
 *    normal tuk-tuk conversation, so they only count inside an emergency phrase.
 *  - Entries marked `generic` (e.g. ជួយផង "help!") raise the alarm on their own, but any more
 *    specific match in the same sentence decides the hotline ("ភ្លើងឆេះ ជួយផង" -> Fire 118).
 */
export const DEFAULT_DATABASE: EmergencyEntry[] = [
  // ---------------- Generic distress (decide the hotline only when nothing more specific matches)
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
    generic: true,
    keywords: ["ជួយផង", "ជួយខ្ញុំផង", "chooy phong", "chouy phong", "help me", "sos", "save me"]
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
    generic: true,
    keywords: ["ជួយខ្ញុំផង", "ជួយផងលោក", "ជួយផងអ្នក", "chooy khnhom phong", "chouy khnom phong"]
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
    generic: true,
    keywords: ["គ្រោះអាសន្ន", "emergency", "danger", "mayday"]
  },

  // ---------------- Security / Police (117)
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
    keywords: ["ចោរ", "ចោរឆក់", "ឆក់កាបូប", "ឆក់ទូរស័ព្ទ", "thief", "robber", "stealing"]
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
    keywords: ["ចោរប្លន់", "ប្លន់", "chor blon", "robbery", "mugging"]
  },
  {
    id: "SEC-009",
    category: "Security",
    intent: "Weapon Threat",
    severity: "CRITICAL",
    khmer: "កាំភ្លើង",
    transliteration: "Kamphleung",
    english: "Gun! / Weapon threat!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["កាំភ្លើង", "កាំបិត", "គំរាម", "ចាក់គ្នា", "ដេញវាយ", "វាយខ្ញុំ", "gun", "knife", "weapon"]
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
    keywords: ["ឈប់ភ្លាម", "ឈប់ឡានភ្លាម", "ឈប់ឥឡូវនេះ", "មិនព្រមឈប់", "ឱ្យខ្ញុំចុះភ្លាម", "បើកទ្វារឱ្យខ្ញុំចុះ",
      "មិនឱ្យខ្ញុំចុះ", "មិនព្រមឱ្យខ្ញុំចុះ", "ចាក់សោទ្វារ", "chhop phliem", "chhub phleam", "let me out"]
  },
  {
    id: "SEC-010",
    category: "Security",
    intent: "Wrong Route / Abduction Risk",
    severity: "CRITICAL",
    khmer: "ខុសផ្លូវហើយ",
    transliteration: "Khos phlov haey",
    english: "Wrong route! Where are you taking me?",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ខុសផ្លូវ", "ខុសទិសដៅ", "បើកទៅណា", "នាំខ្ញុំទៅណា", "មិនមែនផ្លូវនេះ", "ផ្លូវងងឹត", "wrong way", "wrong route"]
  },
  {
    id: "SEC-011",
    category: "Security",
    intent: "Dangerous Driver",
    severity: "HIGH",
    khmer: "បើកលឿនពេក",
    transliteration: "Baek luen pek",
    english: "Driving too fast / drunk driver!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["បើកលឿនពេក", "ស្រវឹង", "ខ្ញុំភ័យណាស់", "drunk driver"]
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
    keywords: ["កុំប៉ះខ្ញុំ", "លែងខ្ញុំ", "កុំចូលជិត", "kom pah khnhom", "don't touch me", "dont touch me", "stay away"]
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
    keywords: ["ចាប់ជំរិត", "ជំរិត", "ចាប់ពង្រត់", "ពង្រត់", "chap chomrit", "kidnap", "kidnapping", "hostage", "abduction"]
  },
  {
    id: "SEC-008",
    category: "Security",
    intent: "Police Request",
    severity: "HIGH",
    khmer: "ហៅប៉ូលីស",
    transliteration: "Hav polis",
    english: "Call the police!",
    action_hotline: "117",
    action_agency: "National Police Hotline (117)",
    keywords: ["ហៅប៉ូលីស", "រកប៉ូលីស", "ប៉ូលីសជួយ", "ហៅនគរបាល", "នគរបាលមក", "១១៧", "call the police", "call police"]
  },

  // ---------------- Medical / Ambulance (119)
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
    keywords: ["ពេទ្យបន្ទាន់", "នាំទៅពេទ្យ", "បញ្ជូនទៅពេទ្យ", "ជូនទៅមន្ទីរពេទ្យ", "peth bantoan", "medical emergency"]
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
    keywords: ["ឡានពេទ្យ", "សង្គ្រោះបន្ទាន់", "១១៩", "lan peth", "lan pet", "ambulance"]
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
    keywords: ["ជួយសង្គ្រោះ", "chooy songkrouh", "rescue"]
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
    keywords: ["សន្លប់", "បាត់ស្មារតី", "sanlob", "fainted", "unconscious", "passed out"]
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
    keywords: ["ហូរឈាម", "ឃាត់ឈាម", "ឈាមច្រើន", "សរសៃឈាម", "hor cheam", "bleeding"]
  },
  {
    id: "MED-006",
    category: "Medical",
    intent: "Breathing / Cardiac Emergency",
    severity: "CRITICAL",
    khmer: "គាំងបេះដូង",
    transliteration: "Koang besdaung",
    english: "Heart attack / Can't breathe!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["គាំងបេះដូង", "ចលនាបេះដូង", "ពិបាកដកដង្ហើម", "ដកដង្ហើមមិនចេញ", "អត់ដកដង្ហើម", "heart attack", "can't breathe", "cant breathe"]
  },
  {
    id: "MED-007",
    category: "Medical",
    intent: "Childbirth / Labor",
    severity: "CRITICAL",
    khmer: "សម្រាលកូន",
    transliteration: "Samral kon",
    english: "Giving birth / Water broke!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["សម្រាលកូន", "ទឹកភ្លោះ", "giving birth", "in labor"]
  },
  {
    id: "MED-008",
    category: "Medical",
    intent: "Seizure / Poisoning",
    severity: "CRITICAL",
    khmer: "ប្រកាច់",
    transliteration: "Brakach",
    english: "Seizure / Poisoning!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ប្រកាច់", "ពុលថ្នាំ", "ពុលអាហារ", "seizure", "poisoning", "overdose"]
  },
  {
    id: "MED-009",
    category: "Medical",
    intent: "Injury / Fracture",
    severity: "HIGH",
    khmer: "បាក់ជើង",
    transliteration: "Bak cheung",
    english: "Broken bone / Seriously injured!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["បាក់ជើង", "បាក់ដៃ", "របួសធ្ងន់", "broken leg", "broken arm", "badly hurt"]
  },
  {
    id: "FIRE-002",
    category: "Medical",
    intent: "Traffic Collision",
    severity: "CRITICAL",
    khmer: "បុកឡាន",
    transliteration: "Bok lan",
    english: "Car crash / Traffic accident!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["បុកឡាន", "បុកម៉ូតូ", "បុកកង់បី", "គ្រោះថ្នាក់ចរាចរណ៍", "bok lan", "car crash", "collision", "traffic accident"]
  },
  {
    id: "FIRE-003",
    category: "Medical",
    intent: "Vehicle Rollover",
    severity: "CRITICAL",
    khmer: "ក្រឡាប់ឡាន",
    transliteration: "Krolap lan",
    english: "Vehicle rolled over / trapped!",
    action_hotline: "119",
    action_agency: "SAMU Emergency Ambulance (119)",
    keywords: ["ក្រឡាប់", "krolap lan", "rollover", "overturned"]
  },

  // ---------------- Fire & Rescue (118)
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
    keywords: ["ភ្លើងឆេះ", "ឆេះ", "ពន្លត់ភ្លើង", "ក្នុងភ្លើង", "ហៅឡានទឹក", "១១៨", "phleung cheh", "fire", "burning"]
  },
  {
    id: "FIRE-004",
    category: "Fire/Accident",
    intent: "Explosion",
    severity: "CRITICAL",
    khmer: "ផ្ទុះ",
    transliteration: "Phtuh",
    english: "Explosion!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ផ្ទុះ", "phtuh", "explosion", "explode", "blast"]
  },
  {
    id: "FIRE-005",
    category: "Fire/Accident",
    intent: "Gas Leak / Smoke",
    severity: "CRITICAL",
    khmer: "ធ្លាយហ្គាស",
    transliteration: "Thleay gas",
    english: "Gas leak / Heavy smoke!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ធ្លាយហ្គាស", "ក្លិនហ្គាស", "ធុងហ្គាស", "ផ្សែង", "ថប់ដង្ហើម", "gas leak", "smoke"]
  },
  {
    id: "FIRE-006",
    category: "Fire/Accident",
    intent: "Electrical Fire",
    severity: "CRITICAL",
    khmer: "ឆ្លងចរន្តអគ្គិសនី",
    transliteration: "Chhlong chorantr",
    english: "Electrical short circuit / electrocution!",
    action_hotline: "118",
    action_agency: "Fire & Rescue (118)",
    keywords: ["ឆ្លងចរន្ត", "ចរន្តអគ្គិសនី", "short circuit", "electrocuted"]
  }
];

/**
 * Everyday transit phrases that contain emergency-looking words. They are blanked out of the
 * sentence BEFORE matching, so "ពូជួយបត់ស្តាំ" (please turn right) or "ភ្លើងស្តុប" (traffic light)
 * never raise an alarm, while a real emergency phrase elsewhere in the same sentence still does.
 */
export const SAFE_PHRASES: string[] = [
  "ជួយបត់", "ជួយលើក", "ជួយទម្លាក់",
  "ភ្លើងស្តុប", "ប៉ុស្តិ៍ប៉ូលីស",
  "ចាក់ហ្គាស", "ចាក់សាំង",
  "ឈប់ត្រង់នេះ", "ឈប់មុខ", "ឈប់នៅ",
  "គិតលុយ", "ABA"
];

/** When several entries match, the more specific emergency service wins. */
const HOTLINE_PRIORITY: Record<string, number> = { "118": 3, "119": 2, "117": 1 };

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

interface Hit {
  entry: EmergencyEntry;
  term: string;
  start: number;
  end: number;
  matchType: MatchResult['matchType'];
}

const isLatin = (s: string) => /^[\x00-\x7F]+$/.test(s);
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Fold common Khmer spelling variants so speech-to-text output matches the database. */
function foldKhmerVariants(text: string): string {
  return text.normalize('NFC').replace(/ឲ្យ|អោយ/g, 'ឱ្យ');
}

export function matchEmergencyIntent(
  rawText: string,
  database: EmergencyEntry[] = DEFAULT_DATABASE
): MatchResult | null {
  if (!rawText || !rawText.trim()) return null;

  // Latin text keeps its spaces (whole-word matching); Khmer is matched without spaces
  // because Khmer is written without word boundaries.
  const normalized = foldKhmerVariants(normalizeText(rawText));
  let compact = normalized.replace(/\s+/g, '');

  // Change 2: blank out everyday phrases before matching.
  for (const safe of SAFE_PHRASES) {
    const s = foldKhmerVariants(normalizeText(safe)).replace(/\s+/g, '');
    if (s) compact = compact.split(s).join('|');
  }
  let latinText = normalized;
  for (const safe of SAFE_PHRASES.filter(isLatin)) {
    latinText = latinText.replace(new RegExp(`\\b${escapeRegExp(normalizeText(safe))}\\b`, 'g'), ' ');
  }

  // Change 3: collect EVERY match instead of returning the first one.
  const hits: Hit[] = [];
  for (const entry of database) {
    const terms = new Map<string, MatchResult['matchType']>();
    terms.set(entry.khmer, 'KHMER_EXACT');
    if (entry.transliteration) terms.set(entry.transliteration, 'TRANSLITERATION');
    for (const kw of entry.keywords || []) if (!terms.has(kw)) terms.set(kw, 'KEYWORD');

    for (const [term, matchType] of terms) {
      const clean = foldKhmerVariants(normalizeText(term));
      if (!clean) continue;
      if (isLatin(clean)) {
        // Whole-word match so "help" doesn't fire inside other words.
        if (new RegExp(`\\b${escapeRegExp(clean)}\\b`).test(latinText)) {
          hits.push({ entry, term, start: -1, end: -1, matchType });
        }
      } else {
        const needle = clean.replace(/\s+/g, '');
        for (let i = compact.indexOf(needle); i !== -1; i = compact.indexOf(needle, i + 1)) {
          hits.push({ entry, term, start: i, end: i + needle.length, matchType });
        }
      }
    }
  }
  if (hits.length === 0) return null;

  // Change 4: a word inside a longer matched word doesn't count on its own
  // (e.g. ភ្លើង inside កាំភ្លើង "gun").
  const khmerHits = hits.filter(h => h.start >= 0);
  const kept = hits.filter(h =>
    h.start < 0 ||
    !khmerHits.some(o => o !== h && o.start <= h.start && o.end >= h.end && (o.end - o.start) > (h.end - h.start))
  );

  // Change 3 (cont.): specific emergencies beat generic cries like ជួយផង; among specific
  // matches the more specialised service wins (Fire 118 > Ambulance 119 > Police 117).
  const specific = kept.filter(h => !h.entry.generic);
  const pool = specific.length > 0 ? specific : kept;
  pool.sort((a, b) =>
    (HOTLINE_PRIORITY[b.entry.action_hotline] ?? 0) - (HOTLINE_PRIORITY[a.entry.action_hotline] ?? 0) ||
    (b.end - b.start) - (a.end - a.start)
  );
  const best = pool[0];

  const confidence = best.matchType === 'KHMER_EXACT' ? 0.98 : best.matchType === 'TRANSLITERATION' ? 0.90 : 0.85;
  return { matchedEntry: best.entry, confidence, matchType: best.matchType, matchedText: best.term };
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
