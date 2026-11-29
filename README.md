# Phnom Penh Transit SOS - Emergency Passenger Safety Web App

A production-ready, client-side emergency SOS web application designed for passengers in transit (such as taxis, remorques, or tuk-tuks in Phnom Penh, Cambodia). 

The app captures live audio from the passenger's microphone, monitors for spoken Khmer distress keywords in real-time, cross-references a normalized emergency database, and triggers an interactive **5-second safety interlock countdown** before dispatching emergency hotlines and GPS telemetry.

---

## Key Features

1. **Voice-Activated Khmer Emergency Detection:**
   - Real-time microphone capture via Web Audio API (`navigator.mediaDevices.getUserMedia`).
   - Streaming Speech-to-Text pipeline supporting Khmer (`km-KH`) with Web Speech API and streaming buffer architecture.
   - Live oscilloscope / frequency bar audio wave visualizer rendered dynamically on HTML5 Canvas.

2. **Khmer Emergency Intent Matching Engine:**
   - Built-in structured dataset (`database.json`) covering Security, Medical, and Fire/Accident categories.
   - Advanced text normalization removing zero-width spaces (`\u200B-\u200D`), punctuation (Khan ៕, Lekh To ៗ), and space insensitivity.
   - Rolling 5-second transcription buffer with live decay.

3. **Safety Interlock (False-Positive Prevention):**
   - High-contrast **Emergency Override Modal** with visual strobe pulsation.
   - Dual-tone emergency siren synthesizer generated via Web Audio API oscillators.
   - **5-second countdown timer** with circular SVG countdown and single-touch **"CANCEL / FALSE ALARM"** override button to prevent accidental dispatches.

4. **Action Dispatcher & Telemetry:**
   - Real-time GPS coordinates (`navigator.geolocation`) with Phnom Penh sector estimation (Daun Penh, BKK1, Toul Kork, etc.).
   - One-click direct emergency hotline dialing protocols:
     - **117** — National Police (នគរបាលជាតិ)
     - **119** — SAMU Emergency Ambulance (សង្គ្រោះបន្ទាន់)
     - **118** — Fire & Rescue Department (ពន្លត់អគ្គីភ័យ)
   - Pre-formatted emergency SMS & coordinates link generator.

5. **Transit Safety Innovations:**
   - **Stealth / Disguised Screen Mode:** Conceals the app behind a minimalist vehicle clock / fare meter with silent discreet triggers.
   - **Quick-Test Voice Console:** Instant simulation buttons for testing Khmer triggers (`ជួយផង`, `ឈប់ភ្លាម`, `ពេទ្យបន្ទាន់`, `ភ្លើងឆេះ`) on any device.

---

## Project Structure

```
├── index.html                     # Application entry point with responsive meta & Khmer fonts
├── src/
│   ├── main.tsx                   # React DOM root
│   ├── App.tsx                    # App state: mic, speech recognition, GPS, countdown, dispatch
│   ├── sos-engine.ts              # Khmer emergency phrase database, text normalizer, intent matcher, alarm
│   ├── whisper-engine.ts          # Voice detection + sends spoken phrases to our model server
│   ├── types.ts                   # Shared TypeScript types
│   ├── index.css                  # Tailwind CSS, Leaflet map, and pulse animations
│   └── components/
│       ├── NavigationBar.tsx      # Layout switcher
│       ├── PassengerShieldView.tsx  # Layout 1: minimalist mobile-first view
│       ├── CommandCenterView.tsx    # Layout 2: segmented-tab dashboard
│       └── TransitHudView.tsx       # Layout 3: interactive map HUD
├── server/
│   └── asr_server.py              # Runs our fine-tuned Whisper model for the app (port 8765)
├── public/
│   └── database.json              # Static Khmer emergency keyword & hotline database
├── finetune/                      # Whisper LoRA fine-tuning (speech-to-text model)
│   ├── train_sengtha.ipynb        # Fine-tune + benchmark sengtha/whisper-base-khmer
│   ├── train_seanghay_small.ipynb # Same pipeline for seanghay/whisper-small-khmer-v2
│   ├── requirements.txt           # Python dependencies for the notebooks
│   ├── augment_tuktuk_noise.py    # Synthetic tuk-tuk engine/road noise augmentation
│   ├── structure_training_data.py # Builds the train/val/test JSONL manifests
│   ├── generate_voxpocket_*.ipynb # VoxPocket TTS dataset generation (Colab)
│   ├── test_voxpocket.py          # VoxPocket voice/emotion test script
│   ├── app_model/                 # Final LoRA + replay adapter used by the app (8.7 MB)
│   ├── experiments/               # Held-out split, LoRA vs full, FLEURS forgetting check, replay fix
│   ├── results/                   # Metrics JSON + charts for each trained model
│   └── archive/                   # Superseded scripts and notebooks (kept for history)
├── Report/                        # Course progress report
└── README.md                      # Documentation & testing guide
```

The dataset (`Data/sos_voice/` with `audio/`, `audio_noisy/`, `train.jsonl`, `val.jsonl`) and trained
LoRA weights (`finetune/saved_lora_*`) are git-ignored; place `Data/` in the project root to run the notebooks.

---

## Khmer Emergency Phrases Monitored

| ID | Category | Khmer Phrase | Transliteration | Meaning | Action Hotline |
|---|---|---|---|---|---|
| `SEC-001` | Security | **ជួយផង** | *Chooy phong* | Help me! | `117` (Police) |
| `SEC-002` | Security | **ជួយខ្ញុំផង** | *Chooy khnhom phong* | Please help me! | `117` (Police) |
| `SEC-003` | Security | **ចោរ** | *Chor* | Thief / Robber! | `117` (Police) |
| `SEC-004` | Security | **ចោរប្លន់** | *Chor blon* | Armed robbery! | `117` (Police) |
| `SEC-005` | Security | **ឈប់ភ្លាម** | *Chhop phliem* | Stop immediately! | `117` (Police) |
| `SEC-006` | Security | **កុំប៉ះខ្ញុំ** | *Kom pah khnhom* | Don't touch me! | `117` (Police) |
| `SEC-007` | Security | **ចាប់ជំរិត** | *Chap chomrit* | Kidnapping / Abduction | `117` (Police) |
| `MED-001` | Medical | **ពេទ្យបន្ទាន់** | *Peth bantoan* | Emergency Medical | `119` (Ambulance) |
| `MED-002` | Medical | **ឡានពេទ្យ** | *Lan peth* | Call an ambulance! | `119` (Ambulance) |
| `FIRE-001` | Fire/Accident | **ភ្លើងឆេះ** | *Phleung cheh* | Fire burning! | `118` (Fire) |
| `FIRE-002` | Fire/Accident | **បុកឡាន** | *Bok lan* | Vehicle collision! | `118` / `117` |

---

## How to Run Locally

### 1. Prerequisites
Ensure you have **Node.js (v18+)** installed.

### 2. Installation
Clone or navigate to the project directory and install dependencies:
```bash
npm install
```

### 3. Development Server
Start the local development server:
```bash
npm run dev
```
The server will start at `http://localhost:3000`.

### 3b. Use our fine-tuned Khmer speech model (recommended)
By default the app uses our own Whisper model (`sengtha/whisper-base-khmer` + our LoRA + replay adapter in
`finetune/app_model/`), which works in every browser, including Brave. Start the model server in a second terminal:
```bash
pip install torch transformers==4.57.6 peft==0.17.1 numpy
python server/asr_server.py
```
Then open the app and press START. The bar under the navigation shows **Speech engine: KhmerSOS model ● server online**.
- The app detects when you start and stop speaking, sends that phrase to the server, and runs the SOS matcher on the Khmer text.
- If the server is not running, the app falls back to the browser's speech recognition (Chrome/Edge only).
- You can switch engines at any time with the **KhmerSOS model / Browser** buttons.
- The first start downloads the base model from Hugging Face (~290 MB).

### 4. Production Build
To create a production-optimized build:
```bash
npm run build
```
The compiled assets will be output to `/dist`.

---

## Testing Protocol & Verification

1. **Microphone Activation:**
   - Click the central **"START SOS"** button.
   - Allow microphone permissions in your browser.
   - Notice the green active indicator and the real-time audio waveform responding to ambient sounds.

2. **Testing Voice Detection (Simulated or Spoken):**
   - Click any of the **Quick Test Spoken Khmer Triggers** in the test console:
     - Click `ជួយផង (Help!)` to trigger Security SOS (Hotline 117).
     - Click `ពេទ្យបន្ទាន់ (Medical)` to trigger Medical SOS (Hotline 119).
   - Alternatively, speak the phrase into the microphone if your browser supports Khmer speech recognition.

3. **Verifying False-Positive Safety Interlock:**
   - When triggered, observe the high-contrast **Emergency Override Modal** flash red with the pulsing sound alarm.
   - Notice the 5-second countdown timer.
   - Click **"CANCEL / FALSE ALARM (បោះបង់)"** to immediately abort the alert and silence the siren.

4. **Verifying Emergency Dispatch Protocol:**
   - Trigger a phrase and let the 5-second countdown expire without clicking cancel.
   - Confirm that the **Dispatched Protocol Screen** appears with the matched incident category, live GPS coordinates, direct `tel:117` / `tel:119` hotline links, and one-click SMS coordinate copy.
