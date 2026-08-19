// Persistent board state: three ordered buckets, kept in localStorage.

export const BUCKETS = ['today', 'next', 'later'];

const KEY = 'dual-list.board.v1';
const SETTINGS_KEY = 'dual-list.settings.v1';

const emptyBoard = () => ({ today: [], next: [], later: [] });

let board = load();
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw) return emptyBoard();
    const next = emptyBoard();
    for (const bucket of BUCKETS) {
      if (!Array.isArray(raw[bucket])) continue;
      next[bucket] = raw[bucket]
        .filter((item) => item && typeof item.text === 'string')
        .map((item) => ({
          id: String(item.id || newId()),
          text: item.text,
          done: Boolean(item.done),
          createdAt: Number(item.createdAt) || Date.now(),
        }));
    }
    return next;
  } catch {
    return emptyBoard();
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(board));
  } catch {
    /* private mode / quota — the board still works for this session */
  }
  listeners.forEach((fn) => fn(board));
}

function newId() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(board);
  return () => listeners.delete(fn);
}

export function getBoard() {
  return board;
}

export function find(id) {
  for (const bucket of BUCKETS) {
    const index = board[bucket].findIndex((item) => item.id === id);
    if (index !== -1) return { bucket, index, item: board[bucket][index] };
  }
  return null;
}

/** Adds items to the end of their bucket. Accepts `{ text, bucket }` objects. */
export function add(entries) {
  const created = [];
  for (const entry of [].concat(entries)) {
    const text = entry.text.trim();
    if (!text) continue;
    const bucket = BUCKETS.includes(entry.bucket) ? entry.bucket : 'today';
    const item = { id: newId(), text, done: false, createdAt: Date.now() };
    board[bucket].push(item);
    created.push(item);
  }
  if (created.length) persist();
  return created;
}

export function update(id, patch) {
  const hit = find(id);
  if (!hit) return;
  Object.assign(hit.item, patch);
  persist();
}

export function remove(id) {
  const hit = find(id);
  if (!hit) return;
  board[hit.bucket].splice(hit.index, 1);
  persist();
}

/** Moves an item to `bucket` at `index` (clamped; -1 or omitted appends). */
export function move(id, bucket, index = -1) {
  const hit = find(id);
  if (!hit || !BUCKETS.includes(bucket)) return;
  board[hit.bucket].splice(hit.index, 1);
  const target = board[bucket];
  const at = index < 0 || index > target.length ? target.length : index;
  target.splice(at, 0, hit.item);
  persist();
}

export function clearDone() {
  let changed = false;
  for (const bucket of BUCKETS) {
    const kept = board[bucket].filter((item) => !item.done);
    if (kept.length !== board[bucket].length) {
      board[bucket] = kept;
      changed = true;
    }
  }
  if (changed) persist();
}

// --- transcription settings -------------------------------------------------

const defaultSettings = { baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'whisper-1', defaultBucket: 'today' };

export function getSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...defaultSettings };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
