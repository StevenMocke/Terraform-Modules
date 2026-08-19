import { BUCKETS, subscribe, getBoard, add, update, remove, move, find, clearDone, getSettings, saveSettings } from './store.js';
import { parseItems } from './parse.js';
import { startCapture, backendName } from './transcribe.js';
import { enableDragAndDrop } from './dnd.js';

const $ = (selector) => document.querySelector(selector);

const board = $('#board');
const micButton = $('#mic');
const micLabel = micButton.querySelector('.mic-label');
const statusLine = $('#status');
const bucketSelect = $('#default-bucket');
const dialog = $('#settings');

let settings = getSettings();
let pendingFocusId = null;
let statusTimer = null;

// ---------------------------------------------------------------- rendering

function setStatus(message, { error = false, sticky = false } = {}) {
  clearTimeout(statusTimer);
  statusLine.textContent = message;
  statusLine.classList.toggle('error', error);
  if (message && !sticky) statusTimer = setTimeout(() => setStatus(''), error ? 8000 : 4000);
}

function cardFor(item) {
  const li = document.createElement('li');
  li.className = `card${item.done ? ' done' : ''}`;
  li.dataset.id = item.id;
  li.tabIndex = 0;

  const grip = document.createElement('div');
  grip.className = 'grip';
  grip.setAttribute('aria-hidden', 'true');

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = item.done;
  check.setAttribute('aria-label', `Mark “${item.text}” done`);
  check.addEventListener('change', () => update(item.id, { done: check.checked }));

  const text = document.createElement('div');
  text.className = 'text';
  text.contentEditable = 'true';
  text.setAttribute('role', 'textbox');
  text.spellcheck = false;
  text.textContent = item.text;
  text.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      text.blur();
    } else if (event.key === 'Escape') {
      text.textContent = item.text;
      text.blur();
    }
  });
  text.addEventListener('paste', (event) => {
    event.preventDefault();
    document.execCommand('insertText', false, (event.clipboardData?.getData('text/plain') || '').replace(/\s+/g, ' '));
  });
  text.addEventListener('blur', () => {
    const next = text.textContent.trim();
    if (!next) remove(item.id);
    else if (next !== item.text) update(item.id, { text: next });
  });

  const del = document.createElement('button');
  del.className = 'remove';
  del.type = 'button';
  del.textContent = '×';
  del.setAttribute('aria-label', `Delete “${item.text}”`);
  del.addEventListener('click', () => remove(item.id));

  li.append(grip, check, text, del);
  return li;
}

function render(state) {
  for (const bucket of BUCKETS) {
    const list = board.querySelector(`[data-cards="${bucket}"]`);
    const fragment = document.createDocumentFragment();
    state[bucket].forEach((item) => fragment.append(cardFor(item)));
    list.replaceChildren(fragment);
    board.querySelector(`[data-count="${bucket}"]`).textContent = state[bucket].length;
  }
  if (pendingFocusId) {
    board.querySelector(`.card[data-id="${CSS.escape(pendingFocusId)}"]`)?.focus();
    pendingFocusId = null;
  }
}

// ------------------------------------------------------------------- adding

function ingest(transcript, { spoken = false } = {}) {
  const items = parseItems(transcript, bucketSelect.value);
  if (!items.length) {
    setStatus(spoken ? 'Didn’t catch anything — try again.' : 'Nothing to add.');
    return;
  }
  add(items);
  const where = [...new Set(items.map((item) => item.bucket))].join(', ');
  setStatus(`Added ${items.length} item${items.length > 1 ? 's' : ''} → ${where}.`);
}

$('#quick-add').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#quick-input');
  ingest(input.value);
  input.value = '';
});

// ------------------------------------------------------------------ capture

let session = null;
let latched = false;
let pressedAt = 0;

function setMicState(state) {
  micButton.classList.toggle('recording', state === 'recording');
  micButton.classList.toggle('busy', state === 'busy');
  micLabel.textContent =
    state === 'recording' ? (latched ? 'Tap to stop' : 'Listening…') : state === 'busy' ? 'Transcribing…' : 'Hold to talk';
}

async function startRecording() {
  if (session) return;
  try {
    settings = getSettings();
    session = await startCapture(settings);
    setMicState('recording');
    setStatus(session.backend === 'whisper' ? 'Recording — Whisper will transcribe.' : 'Recording — browser speech recognition.', { sticky: true });
  } catch (error) {
    session = null;
    setMicState('idle');
    setStatus(error.message, { error: true });
  }
}

async function stopRecording() {
  if (!session) return;
  const current = session;
  session = null;
  latched = false;
  setMicState('busy');
  try {
    const transcript = await current.stop();
    if (!transcript) setStatus('No speech detected.');
    else ingest(transcript, { spoken: true });
  } catch (error) {
    setStatus(error.message, { error: true });
  } finally {
    setMicState('idle');
  }
}

micButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (session && latched) {
    stopRecording();
    return;
  }
  pressedAt = Date.now();
  startRecording();
});

micButton.addEventListener('pointerup', () => {
  if (!session) return;
  // A quick tap latches recording on; a real press-and-hold ends with the release.
  if (Date.now() - pressedAt < 400) {
    latched = true;
    setMicState('recording');
  } else {
    stopRecording();
  }
});

micButton.addEventListener('keydown', (event) => {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  event.preventDefault();
  if (event.repeat) return;
  if (session) stopRecording();
  else {
    latched = true;
    startRecording();
  }
});

// ---------------------------------------------------------- move + shortcuts

enableDragAndDrop(board, {
  onDrop: (id, bucket, index) => {
    pendingFocusId = id;
    move(id, bucket, index);
  },
  onCancel: () => render(getBoard()),
});

board.addEventListener('keydown', (event) => {
  if (!event.altKey) return;
  const card = event.target.closest('.card');
  if (!card) return;
  const hit = find(card.dataset.id);
  if (!hit) return;

  const column = BUCKETS.indexOf(hit.bucket);
  let target = null;

  if (event.key === 'ArrowLeft' && column > 0) target = [BUCKETS[column - 1], hit.index];
  else if (event.key === 'ArrowRight' && column < BUCKETS.length - 1) target = [BUCKETS[column + 1], hit.index];
  else if (event.key === 'ArrowUp' && hit.index > 0) target = [hit.bucket, hit.index - 1];
  else if (event.key === 'ArrowDown') target = [hit.bucket, hit.index + 1];
  if (!target) return;

  event.preventDefault();
  pendingFocusId = hit.item.id;
  move(hit.item.id, target[0], target[1]);
});

$('#clear-done').addEventListener('click', clearDone);

// ------------------------------------------------------------------ settings

bucketSelect.value = settings.defaultBucket;
bucketSelect.addEventListener('change', () => {
  settings = saveSettings({ defaultBucket: bucketSelect.value });
});

$('#open-settings').addEventListener('click', () => {
  settings = getSettings();
  $('#set-base').value = settings.baseUrl;
  $('#set-key').value = settings.apiKey;
  $('#set-model').value = settings.model;
  dialog.showModal();
});

dialog.addEventListener('close', () => {
  if (dialog.returnValue !== 'save') return;
  settings = saveSettings({
    baseUrl: $('#set-base').value.trim() || 'https://api.openai.com/v1',
    apiKey: $('#set-key').value.trim(),
    model: $('#set-model').value.trim() || 'whisper-1',
  });
  announceBackend();
});

function announceBackend() {
  const backend = backendName(settings);
  setStatus(
    backend === 'whisper'
      ? `Speech → Whisper at ${new URL(settings.baseUrl).host}.`
      : backend === 'browser'
        ? 'Speech → browser recognition. Add a Whisper endpoint in ⚙ for better accuracy.'
        : 'No speech backend available — add a Whisper endpoint in ⚙, or type items.',
    { error: backend === 'none' },
  );
}

subscribe(render);
announceBackend();
