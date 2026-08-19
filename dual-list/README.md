# Dual List

An installable, offline-capable PWA for talking your to-dos into a phone. Speak
once, and what you said becomes separate cards sorted into three lists —
**Today**, **Next**, **Later** — which you then drag around with your thumb.

No build step, no framework, no backend of its own: plain ES modules, a service
worker, and `localStorage`.

## Install it on a phone

Service workers and the microphone both require a **secure context**, so the app
must be served over HTTPS (or `localhost`). Any static host will do — GitHub
Pages, Netlify, Cloudflare Pages, or a box on your LAN with a real certificate.

- **Android / Chrome:** open the URL and tap **Install** in the toolbar (the app
  surfaces its own button once Chrome offers the prompt).
- **iOS / Safari:** Share → *Add to Home Screen*. Safari has no install prompt,
  so the in-app button never appears there — that's expected.

Once installed it launches standalone (no browser chrome), keeps working with no
network, and respects the notch and home indicator via safe-area insets.

Locally:

```bash
python3 -m http.server 8000      # from the repo root
# then open http://localhost:8000/dual-list/
```

## Speaking to it

Press and hold **Hold to talk** and speak; release to transcribe. A short tap
latches recording on instead, so you can talk hands-free and tap again to stop.
`Enter`/`Space` do the same when the button has focus.

One breath can hold several items — they get split on pauses, semicolons, and
joiners like *"and then"*:

> "Um, I need to call the plumber today, and then book flights for tomorrow,
> and later renew my passport"

becomes three cards, in three different lists:

| List  | Card              | Routed by  |
| ----- | ----------------- | ---------- |
| Today | Call the plumber  | "today"    |
| Next  | Book flights      | "tomorrow" |
| Later | Renew my passport | "later"    |

Filler ("um", "uh") and framing ("I need to", "note to self:") are stripped.
Anything with no time cue goes to the **Default** list picked in the composer.
A cue only routes a card when it frames the sentence, so *"the later flight is
cheaper"* stays put.

## Moving things around

On a phone one list fills the screen and the tabs across the top switch between
them:

- **Swipe** left/right across the board, or tap a tab.
- **Drag** a card by its dotted handle to reorder it; the board auto-scrolls when
  you hold the card near an edge.
- **Drag a card onto a tab** to file it in that list. Hold it over the tab for a
  moment and that list opens, so you can drop the card exactly where you want it.

On a desktop all three lists sit side by side and a card can be dragged from
anywhere on its body. `Esc` cancels a drag in flight, and with a card focused,
`Alt`+`←`/`→` changes list while `Alt`+`↑`/`↓` reorders.

Tap the text to edit in place (`Enter` commits, `Esc` reverts, emptying it
deletes the card), tick the checkbox to complete, and **Clear done** sweeps.

## Transcription backends

Set these under ⚙:

- **Whisper (recommended).** Any OpenAI-compatible `/audio/transcriptions`
  endpoint. For the hosted one, leave the base URL at `https://api.openai.com/v1`,
  paste an API key, and keep the model as `whisper-1`. Audio is recorded with
  `MediaRecorder` and POSTed as one file when you stop talking.
- **Local Whisper.** Point the base URL at a `whisper.cpp` or `faster-whisper`
  server (e.g. `http://localhost:8080/v1`) and leave the key blank — audio never
  leaves your network.
- **Browser recognition (default).** With no endpoint configured it falls back to
  the built-in `SpeechRecognition` API — zero setup, works on Chrome/Edge/Safari,
  and noticeably less accurate on names and long sentences.

The API key is stored in the device's `localStorage` and sent only to the
endpoint you configured; the service worker never caches audio or API calls.
That's fine for a personal tool on your own phone — if you host this somewhere
shared, put the key behind a small proxy instead.

## Offline

The service worker precaches the app shell and serves it cache-first, so a cold
launch in airplane mode works and the board (kept in `localStorage`) is intact.
Only transcription needs the network, and only when it points at a remote
endpoint. Ship a new version by bumping `CACHE` in `sw.js`.

## Tests

```bash
node --test dual-list/test/*.test.mjs
```

Covers the transcript parser — splitting, cue routing, and filler stripping.

## Layout

```
dual-list/
├── index.html
├── manifest.webmanifest
├── sw.js                   offline shell
├── styles.css              mobile-first; three columns from 781px up
├── icons/
├── js/
│   ├── app.js              rendering, capture UI, tabs, swipe, install
│   ├── store.js            board state + localStorage
│   ├── parse.js            transcript → items, routed by time cue
│   ├── transcribe.js       Whisper endpoint + browser-recognition fallback
│   └── dnd.js              pointer drag and drop, tab drop targets, auto-scroll
└── test/parse.test.mjs
```
