# Dual List

A voice-first to-do board. Talk at it, and what you said becomes separate cards
sorted into three lists — **Today**, **Next**, **Later** — which you can then
drag around.

No build step, no framework, no server of its own: plain ES modules, and the
board lives in `localStorage`.

## Run it

```bash
python3 -m http.server 8000     # from the repo root
# then open http://localhost:8000/dual-list/
```

A server is needed because the app uses ES modules (`file://` blocks them), and
microphone access requires `localhost` or HTTPS.

## Speaking to it

Press and hold **Hold to talk** and speak; release to transcribe. A short tap
latches recording on instead, so you can talk hands-free and tap again to stop.
`Enter`/`Space` do the same when the button has focus.

One breath can hold several items — they get split on pauses, semicolons, and
joiners like *"and then"*:

> "Um, I need to call the plumber today, and then book flights for tomorrow,
> and later renew my passport"

becomes three cards, in three different lists:

| List  | Card              | Routed by      |
| ----- | ----------------- | -------------- |
| Today | Call the plumber  | "today"        |
| Next  | Book flights      | "tomorrow"     |
| Later | Renew my passport | "later"        |

Filler ("um", "uh") and framing ("I need to", "note to self:") are stripped.
Anything with no time cue goes to the **Default list** picker in the toolbar.
A cue only routes a card when it frames the sentence, so *"the later flight is
cheaper"* stays put.

## Transcription backends

Set these under ⚙:

- **Whisper (recommended).** Any OpenAI-compatible `/audio/transcriptions`
  endpoint. For the hosted one, leave the base URL at `https://api.openai.com/v1`,
  paste an API key, and keep the model as `whisper-1`. Audio is recorded with
  `MediaRecorder` and POSTed as a single file when you stop talking.
- **Local Whisper.** Point the base URL at a `whisper.cpp` or `faster-whisper`
  server (e.g. `http://localhost:8080/v1`) and leave the key blank — audio never
  leaves the machine.
- **Browser recognition (default).** With no endpoint configured it falls back to
  the built-in `SpeechRecognition` API — zero setup, Chrome/Edge/Safari only, and
  noticeably less accurate on names and long sentences.

The API key is stored in this browser's `localStorage` and sent only to the
endpoint you configured. That's fine for a personal tool on your own machine; if
you host this anywhere shared, put the key behind a small proxy instead.

## Moving things around

- **Drag** a card anywhere within or between lists — grab the dotted handle on
  touch, or anywhere on the card with a mouse. `Esc` cancels a drag in flight.
- **Keyboard:** focus a card and use `Alt`+`←`/`→` to change list, `Alt`+`↑`/`↓`
  to reorder.
- Click the text to edit in place (`Enter` commits, `Esc` reverts, emptying it
  deletes the card), tick the checkbox to complete, and **Clear done** sweeps.

## Tests

```bash
node --test dual-list/test/*.test.mjs
```

Covers the transcript parser — splitting, cue routing, and filler stripping.

## Layout

```
dual-list/
├── index.html
├── styles.css
├── js/
│   ├── app.js          rendering, capture UI, keyboard shortcuts
│   ├── store.js        board state + localStorage
│   ├── parse.js        transcript → items, routed by time cue
│   ├── transcribe.js   Whisper endpoint + browser-recognition fallback
│   └── dnd.js          pointer-based drag and drop
└── test/parse.test.mjs
```
