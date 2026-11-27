# KiriTTS API

KiriTTS is a Khmer-first speech platform with an OpenAI-compatible API. Anything written
against `openai.audio.speech` or `openai.audio.transcriptions` works by changing the
`base_url` and the model/voice names.

- **Base URL:** `https://api.kiritts.com/v1`
- **Auth:** `Authorization: Bearer <API_KEY>` (WebSockets: `?token=<API_KEY>`)
- **Keys:** created at https://kiritts.com/dashboard/api
- **Docs:** https://kiritts.com/docs
- **MCP server:** `https://mcp.kiritts.com/mcp` — see "MCP server" below before writing code

## Read this first — the mistakes to avoid

1. **The TTS model is `kiritts`; the STT model is `kiristt`.** Different spelling, easy to
   swap by accident. Any other model name returns `404 model_not_found`. STT also has
   `kiristt-pro` (Pro mode) — but default to `kiristt`; use Pro only when asked (see below).
2. **`voice` is a KiriTTS voice name**, e.g. `"Maly"` — not an OpenAI voice like `alloy`.
   A cloned voice's id from `/v1/audio/voice-clones` also goes in this field.
3. **`input` is capped at 4096 characters.** Chunk longer text on sentence boundaries and
   concatenate the audio, or stream chunk by chunk.
4. **`instructions` is capped at 100 characters and cannot be combined with a `speed`
   other than `1.0`.** Sending both is a validation error, not a silent win for one.
5. **Never ship the API key to a browser.** Proxy through a server route or edge function.
6. **Long or unattended audio goes to the jobs endpoint**, not the synchronous one — the
   sync call holds the connection open for the whole transcription and can time out.

## Text to speech — `POST /v1/audio/speech`

| Field             | Type   | Default | Notes                                                                        |
| ----------------- | ------ | ------- | ---------------------------------------------------------------------------- |
| `model`           | string | —       | `kiritts` — the one TTS model                                                |
| `input`           | string | —       | Text to speak. Max 4096 characters.                                          |
| `voice`           | string | —       | Voice name or cloned-voice id. Also accepts `{ "id": "..." }`.               |
| `instructions`    | string | —       | Style guidance (tone, emotion, pacing). Max 100 chars. Requires `speed` 1.0. |
| `response_format` | enum   | `mp3`   | `mp3` `opus` `aac` `flac` `wav` `pcm`                                        |
| `speed`           | float  | `1.0`   | 0.7 – 1.2                                                                    |
| `stream_format`   | enum   | —       | `sse` or `audio`. Omit for a single buffered file.                           |

Returns the audio bytes with the matching content type (`audio/mpeg`, `audio/wav`, …).

```bash
curl -X POST https://api.kiritts.com/v1/audio/speech \
  -H "Authorization: Bearer $KIRITTS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kiritts",
    "voice": "Maly",
    "input": "សួស្តី ពិភពលោក!",
    "response_format": "mp3"
  }' --output speech.mp3
```

With the OpenAI SDK — only `base_url` and the names change:

```python
from openai import OpenAI

client = OpenAI(api_key=os.environ["KIRITTS_API_KEY"],
                base_url="https://api.kiritts.com/v1")

client.audio.speech.create(
    model="kiritts",
    voice="Maly",
    input="សួស្តី ពិភពលោក!",
    response_format="mp3",
).stream_to_file("speech.mp3")
```

```ts
const res = await fetch('https://api.kiritts.com/v1/audio/speech', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${process.env.KIRITTS_API_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: 'kiritts',
    voice: 'Maly',
    input: 'សួស្តី ពិភពលោក!',
    response_format: 'mp3',
  }),
})
const audio = Buffer.from(await res.arrayBuffer())
```

### Streaming

`stream_format: "sse"` returns `text/event-stream`. Each `speech.audio.delta` carries a
base64 chunk in `audio`; `speech.audio.done` closes with a `usage` object. Concatenate the
deltas to rebuild the file.

```ts
for (const line of decoder.decode(value).split('\n')) {
  if (!line.startsWith('data: ')) continue
  const event = JSON.parse(line.slice(6))
  if (event.type === 'speech.audio.delta') {
    chunks.push(Uint8Array.from(atob(event.audio), (c) => c.charCodeAt(0)))
  } else if (event.type === 'speech.audio.done') {
    console.log('usage', event.usage)
  }
}
```

`stream_format: "audio"` returns the raw audio body, chunked — pipe it straight to a
player. Ask for `wav` and the header is prepended so playback can start on chunk one.

```bash
curl -N https://api.kiritts.com/v1/audio/speech \
  -H "Authorization: Bearer $KIRITTS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"kiritts","voice":"Maly","input":"Hello!","response_format":"wav","stream_format":"audio"}' \
  | ffplay -nodisp -autoexit -
```

Streaming costs the same as a buffered request. Use it for time-to-first-audio (~1s), not
to save credits.

## Speech to text — `POST /v1/audio/transcriptions`

Multipart form. Model is **`kiristt`** — use it by default. Max upload 500 MB.

**Pro mode — `kiristt-pro`.** A larger model for hard audio (background noise, heavy accents,
fast or overlapping speech), billed at a higher rate per second. Same fields, formats and
jobs endpoint as `kiristt`. Don't pick it on your own: send `kiristt` unless the user asks for
Pro / best accuracy, or `kiristt` has visibly struggled on that recording. When building an
app, expose it as an opt-in toggle that defaults off.

| Field                     | Notes                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `file`                    | Audio file (required)                                                                                                                                              |
| `model`                   | `kiristt` (required; the default choice), or `kiristt-pro` for Pro mode — opt-in only, higher rate                                                                 |
| `language`                | BCP-47 hint, e.g. `km-KH`. Omit to auto-detect.                                                                                                                    |
| `custom_vocabulary`       | Names and jargon to bias towards, comma- or newline-separated (`Kiri TTS, Blizzer, Phnom Penh`). Up to 1000 terms; the bias spreads thin much past 100.            |
| `prompt`                  | OpenAI's field for the same thing — read as a comma-separated term list whenever `custom_vocabulary` is absent or blank.                                           |
| `response_format`         | `json` (default) `text` `verbose_json` `srt` `vtt`                                                                                                                 |
| `timestamp_granularities` | `word` and/or `segment` (default `segment`), as in OpenAI. Requires `response_format=verbose_json`; `word` adds a top-level `words` array of `{word, start, end}`. |
| `temperature`             | Optional float                                                                                                                                                     |

```bash
curl -X POST https://api.kiritts.com/v1/audio/transcriptions \
  -H "Authorization: Bearer $KIRITTS_API_KEY" \
  -F file=@meeting.mp3 \
  -F model=kiristt \
  -F "custom_vocabulary=Kiri TTS, Blizzer, Phnom Penh" \
  -F response_format=verbose_json
```

A model writes what it expects to hear, so a brand or a person it has never met comes back
as whatever sounds closest — "Blizzer" as "blizzard". `custom_vocabulary` fixes the
spelling of the words that actually get misheard; it is a hint, not a script, so a term
that was not spoken is not written. The same field works on the jobs endpoint and on the
realtime socket (as `custom_vocabulary` in `transcription_session.update`), so one term
list serves every channel.

### Async jobs — use this for anything long

`POST /v1/audio/transcriptions/jobs` (fields: `file`, `model=kiristt` — or `kiristt-pro`, defaults to `kiristt` if omitted — optional `language`,
`custom_vocabulary`, `prompt`) returns `202` with a job id immediately, then poll:

- `GET /v1/audio/transcriptions/jobs/{id}` — status. While `processing`, `text` holds
  the transcript so far (flagged `"partial": true`); once `completed` it is the
  finished transcript with final timings. Add `?include_segments=true` for timed segments.
- `GET /v1/audio/transcriptions/jobs/{id}/content?response_format=srt` — the finished
  transcript in any format the sync endpoint offers (`verbose_json` also takes
  `&timestamp_granularities=word`). Returns `409` while still running.
- `GET /v1/audio/transcriptions/jobs?limit=20&status=completed` — recovery path: a result
  whose response never reached you is listed here, so fetch it instead of re-running it.

```python
job = requests.post(
    "https://api.kiritts.com/v1/audio/transcriptions/jobs",
    headers={"Authorization": f"Bearer {KEY}"},
    files={"file": open("lecture.mp3", "rb")},
    data={"model": "kiristt"},
).json()

while job["status"] not in ("completed", "failed"):
    time.sleep(5)
    job = requests.get(
        f"https://api.kiritts.com/v1/audio/transcriptions/jobs/{job['id']}",
        headers={"Authorization": f"Bearer {KEY}"},
    ).json()
```

## Voice clones

- `POST /v1/audio/voice-clones` — multipart `name` + `file` (reference audio, 5–30 s,
  ≤ 10 MB). Returns `{ "id": "..." }`; pass that id as `voice` to `/v1/audio/speech`.
- `GET /v1/audio/voice-clones` — list your clones.
- `DELETE /v1/audio/voice-clones/{voice_id}` — remove one.

Requires a plan with voice cloning enabled. Speech from a cloned voice costs more credits
per character than a standard voice.

## Catalog

- `GET /v1/models` — TTS and STT models, with `max_characters` per model.
- `GET /v1/voices` — standard voices plus the clones this key's account owns.

Treat these as the source of truth; the list below is a snapshot.

- **Female:** Bosba, Maly, Neary, Phanin, Theary
- **Male:** Arun, Bora, Borey, Chanda, Oudom, Rithy, Setha

TTS model: `kiritts` — the only one. There are no versioned ids to pin; any other name
returns `404 model_not_found`.

STT models: `kiristt` (file transcription, the default), `kiristt-pro` (file transcription, Pro
mode — opt-in, higher rate), `stt-realtime` and `stt-realtime-fast` (realtime socket).

## Realtime WebSocket — `wss://api.kiritts.com/v1/realtime`

Auth with `?token=<API_KEY>`. One endpoint, two directions.

### Text in, audio out (default)

`wss://api.kiritts.com/v1/realtime?model=kiritts&token=KEY`

Send: `session.update` (voice, instructions, model) · `conversation.item.create` ·
`response.create` · `response.cancel`
Receive: `session.created` / `session.updated` · `response.created` ·
`response.audio.delta` (base64 PCM in `delta`) · `response.audio.done` · `response.done` ·
`error`

```js
const ws = new WebSocket(
  'wss://api.kiritts.com/v1/realtime?model=kiritts&token=KEY'
)

ws.onopen = () =>
  ws.send(
    JSON.stringify({
      type: 'session.update',
      session: { voice: 'Maly', instructions: 'Speak warmly' },
    })
  )

ws.onmessage = (e) => {
  const event = JSON.parse(e.data)
  if (event.type === 'session.updated') {
    ws.send(
      JSON.stringify({
        type: 'response.create',
        response: { input: 'សួស្តី!' },
      })
    )
  } else if (event.type === 'response.audio.delta') {
    queueAudio(Uint8Array.from(atob(event.delta), (c) => c.charCodeAt(0)))
  }
}
```

There is no speech-to-speech: this direction is TTS only.

### Audio in, text out

`wss://api.kiritts.com/v1/realtime?intent=transcription&token=KEY`

Send: `transcription_session.update` (`input_audio_format` — 24 kHz PCM16 by default —
plus `input_audio_transcription.language` and `.custom_vocabulary`, the same biasing terms
the batch endpoint takes, here as an array and only on the `stt-realtime` model) ·
`input_audio_buffer.append` (base64 PCM16) ·
`input_audio_buffer.commit` (end the turn) · `input_audio_buffer.clear` (discard it)
Receive: `transcription_session.created` / `updated` ·
`conversation.item.input_audio_transcription.delta` (live partials) ·
`…transcription.completed` (`transcript`) · `input_audio_buffer.speech_started` /
`speech_stopped` (server VAD, opt-in) · `input_audio_buffer.committed` · `error`

A turn cleared before it is committed is not billed, and idle silence between turns is not
billed.

## Billing

One monthly credit pool covers everything, metered per endpoint:

- `/v1/audio/speech` — by characters synthesised (streaming costs the same as buffered).
- `/v1/audio/transcriptions` — by seconds of uploaded audio; `kiristt-pro` has a higher
  per-second rate than `kiristt`.
- `/v1/realtime` (ASR) — by seconds streamed and transcribed, priced separately from batch.

Cloned voices cost more per character than standard ones. Live balance:
https://kiritts.com/dashboard/billing

## Errors and limits

```jsonc
// 401 — missing or invalid API key
{ "detail": "Invalid credentials" }
// 403 — plan has no API access, or someone else's cloned voice
{ "detail": "Your plan does not include API access." }
// 404 — wrong model name (remember: TTS kiritts, STT kiristt or kiristt-pro)
{ "detail": { "message": "The model 'whisper-1' does not exist.", "code": "model_not_found" } }
// 413 — upload over 500 MB
// 429 — monthly credit limit reached (not a rate limit; retrying will not help)
{ "detail": "Monthly credit limit exceeded" }
// 429 — rate limit; back off and retry
{ "detail": "Rate limit exceeded: 100 per 1 minute" }
```

Rate limits are per account and set by the plan. Default plan: **100 req/min, 1,000/hour,
5,000/day** per metered endpoint, and **3 concurrent** realtime connections — over the cap
the socket closes with code `4429`.

Retry `429` rate limits with exponential backoff and jitter. Do **not** retry `400`, `401`,
`403`, `404`, or a `429` whose `detail` mentions credits.

## MCP server — when not to write code at all

KiriTTS also runs a remote MCP server at `https://mcp.kiritts.com/mcp` (Streamable HTTP).
If the user's goal is to _use_ Kiri from an assistant — speak text, transcribe a recording,
read transcripts already in their account — rather than to build an integration, point
them there instead of writing code: Claude, ChatGPT, Codex, Cursor, VS Code and Windsurf connect
to it with the URL alone and sign in with the user's Kiri account (OAuth). Hosts that cannot
sign in send `Authorization: Bearer <API_KEY>`. Tools: `text_to_speech`, `transcribe_audio`,
`start_transcription_job` / `get_transcription_job` / `get_transcript` (both transcribe tools
take `model`: `kiristt` by default, `kiristt-pro` for Pro mode),
`list_transcription_jobs` (dashboard history included), `list_voices`, `list_models`,
`clone_voice`, `list_voice_clones`, `delete_voice_clone`. Setup per tool:
https://kiritts.com/mcp. If you are yourself an MCP host (Claude Code), you can add it:
`claude mcp add --transport http kiritts https://mcp.kiritts.com/mcp`, then `/mcp` to sign in;
from Codex: `codex mcp add kiritts --url https://mcp.kiritts.com/mcp` then `codex mcp login kiritts`.

## Implementation checklist

- Key in an env var (`KIRITTS_API_KEY`), never in client bundles or committed files.
- Server-side proxy route for any browser app.
- Split input over 4096 characters on sentence boundaries.
- Stream (`stream_format` or the realtime socket) when a user is waiting on first audio.
- Jobs endpoint + polling for files longer than a minute or two.
- `kiristt` for transcription by default; `kiristt-pro` only as a user-chosen Pro option.
- Backoff on 429; surface the credit-limit case to the user as its own state.
- Cache generated audio by (model, voice, input, speed, instructions) — the same request
  is billed every time.
