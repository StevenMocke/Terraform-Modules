// Speech capture with two backends:
//   1. Whisper — records audio, POSTs it to an OpenAI-compatible
//      /audio/transcriptions endpoint (api.openai.com, or a local
//      whisper.cpp / faster-whisper server).
//   2. The browser's own SpeechRecognition, used when no endpoint is configured.

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

const EXTENSION = { webm: 'webm', ogg: 'ogg', mp4: 'm4a', mpeg: 'mp3', wav: 'wav' };

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function filenameFor(mimeType) {
  const subtype = (mimeType.split('/')[1] || 'webm').split(';')[0];
  return `speech.${EXTENSION[subtype] || 'webm'}`;
}

/** Whisper is used whenever an endpoint is reachable: a key, or a self-hosted base URL. */
export function whisperConfigured(settings) {
  const isDefaultCloud = /(^|\/\/)api\.openai\.com/i.test(settings.baseUrl || '');
  return Boolean(settings.baseUrl) && (Boolean(settings.apiKey) || !isDefaultCloud);
}

export function backendName(settings) {
  if (whisperConfigured(settings)) return 'whisper';
  if (SpeechRecognition) return 'browser';
  return 'none';
}

async function postAudio(blob, settings, mimeType) {
  const body = new FormData();
  body.append('file', blob, filenameFor(mimeType));
  body.append('model', settings.model || 'whisper-1');
  body.append('response_format', 'json');

  const headers = {};
  if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;

  const url = `${settings.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`;
  const response = await fetch(url, { method: 'POST', headers, body });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    let message = detail.slice(0, 200);
    try {
      message = JSON.parse(detail).error?.message || message;
    } catch {
      /* not JSON — keep the raw snippet */
    }
    throw new Error(`Transcription failed (${response.status}): ${message || response.statusText}`);
  }

  const payload = await response.json();
  return (payload.text || '').trim();
}

async function startWhisper(settings) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  recorder.start();

  const ended = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  return {
    backend: 'whisper',
    async stop() {
      if (recorder.state !== 'inactive') recorder.stop();
      await ended;
      stream.getTracks().forEach((track) => track.stop());
      const type = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunks, { type });
      if (blob.size < 1200) return '';
      return postAudio(blob, settings, type);
    },
    cancel() {
      if (recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}

function startBrowserRecognition() {
  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = navigator.language || 'en-US';

  let finalText = '';
  let failure = null;
  let running = true;

  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      if (event.results[i].isFinal) finalText += `${event.results[i][0].transcript} `;
    }
  };
  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    failure = new Error(
      event.error === 'not-allowed'
        ? 'Microphone permission denied.'
        : `Speech recognition error: ${event.error}`,
    );
  };

  const ended = new Promise((resolve) => {
    recognition.onend = () => {
      running = false;
      resolve();
    };
  });

  recognition.start();

  return {
    backend: 'browser',
    async stop() {
      if (running) recognition.stop();
      await ended;
      if (failure) throw failure;
      return finalText.trim();
    },
    cancel() {
      if (running) recognition.abort();
    },
  };
}

/** Begins capture and resolves to a session whose `stop()` returns the transcript. */
export async function startCapture(settings) {
  if (whisperConfigured(settings)) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('This browser cannot record audio — try Chrome, Edge, or Safari over HTTPS.');
    }
    return startWhisper(settings);
  }
  if (SpeechRecognition) return startBrowserRecognition();
  throw new Error('No speech backend: add a Whisper endpoint in settings (⚙), or type items instead.');
}
