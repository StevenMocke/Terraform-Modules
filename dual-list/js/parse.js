// Turns one spoken/typed blob into discrete to-do items, routed by time cues.

// Words that reliably start a new item, used to split on "…, and later …" too.
const NEXT_ITEM = String.raw`also|then|later|tomorrow|today|tonight|next|soon|eventually|some\s?day|asap|this\s+(?:week|morning|afternoon|evening)`;

const SPLIT = new RegExp(
  String.raw`\s*(?:` +
    String.raw`\r?\n|[;•]|` +
    String.raw`,?\s*(?:and\s+then|and\s+also|but\s+also|after\s+that)\s+|` +
    String.raw`,?\s+and\s+(?=(?:${NEXT_ITEM})\b)|` +
    String.raw`\.\s+|` +
    String.raw`,\s+(?=(?:${NEXT_ITEM})\b)` +
  String.raw`)\s*`,
  'i',
);

// Leading noise a dictation engine faithfully keeps: fillers and framing verbs.
const LEAD_NOISE = /^(?:(?:um+|uh+|er+|ah+|okay|ok|so|and|also|then|well|like|yeah)\b[\s,.]*)+/i;
const LEAD_FRAME = /^(?:i\s+(?:need|have|want|ought|got)\s+to|i\s+should|i\s+must|remind\s+me\s+to|remember\s+to|note\s+to\s+self[:,]?|don'?t\s+forget\s+to|make\s+sure\s+(?:to|i)|todo:?|to\s+do:?|add\b(?:\s+a\s+(?:task|to-?do|item))?(?:\s+to\s+(?:my\s+)?list)?[:,]?)\s+/i;

// Cue phrases are matched longest-first so "next week" wins over "next".
const CUES = [
  ['today', /\b(?:today|this\s+morning|this\s+afternoon|this\s+evening|tonight|right\s+now|as\s+soon\s+as\s+possible|asap|urgent(?:ly)?|first\s+thing|by\s+(?:the\s+)?end\s+of\s+(?:the\s+)?day|by\s+eod)\b/i],
  ['next',  /\b(?:tomorrow|next\s+up|this\s+week|later\s+this\s+week|in\s+a\s+(?:couple\s+of\s+)?days?|soon|shortly|next\s+day)\b/i],
  ['later', /\b(?:later\s+on|later|some\s?day|eventually|at\s+some\s+point|when\s+i\s+(?:have|get)\s+(?:the\s+)?time|no\s+rush|next\s+week|next\s+month|next\s+year|down\s+the\s+(?:road|line)|backlog|one\s+of\s+these\s+days)\b/i],
];

// A cue only routes the item when it frames it — at either end, not mid-sentence
// ("book flights for later" routes; "the later flight is cheaper" does not).
function bucketFor(text) {
  for (const [bucket, cue] of CUES) {
    const match = cue.exec(text);
    if (!match) continue;
    const atStart = match.index <= 2;
    const atEnd = match.index + match[0].length >= text.length - 1;
    if (atStart || atEnd) return { bucket, cue: match };
  }
  return null;
}

function stripCue(text, match) {
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  return `${before} ${after}`
    .replace(/\s*\b(?:by|on|in|at|for|until|till)\s*$/i, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

function tidy(text) {
  let out = text.replace(/\s{2,}/g, ' ').trim();
  let previous;
  do {
    previous = out;
    out = out.replace(LEAD_NOISE, '').replace(LEAD_FRAME, '');
  } while (out !== previous);
  out = out.replace(/^[\s,.-]+|[\s,.!-]+$/g, '');
  return out ? out[0].toUpperCase() + out.slice(1) : '';
}

/**
 * @param {string} transcript raw text from Whisper, the browser recognizer, or typing
 * @param {string} fallbackBucket bucket for items with no time cue
 * @returns {{text: string, bucket: string}[]}
 */
export function parseItems(transcript, fallbackBucket = 'today') {
  if (!transcript) return [];
  return transcript
    .split(SPLIT)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const hit = bucketFor(chunk);
      const text = tidy(hit ? stripCue(chunk, hit.cue) : chunk);
      return { text, bucket: hit ? hit.bucket : fallbackBucket };
    })
    .filter((item) => item.text.length > 1);
}
