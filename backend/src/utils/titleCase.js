const { MINOR_WORDS, TERMS, UPPERCASE_ONLY_TERMS } = require('../config/titleCaseTerms');

const minorWords = new Set(MINOR_WORDS);
const terms = new Map(), phrases = [];
for (const term of TERMS) {
  const words = term.split(/\s+/u);
  if (words.length > 1) phrases.push({ key: words.map(word => word.toLowerCase()), words });
  else terms.set(term.toLowerCase(), term);
}
phrases.sort((a, b) => b.key.length - a.key.length);
const uppercaseOnly = new Map(UPPERCASE_ONLY_TERMS.map(term => [term.toLowerCase(), term]));
const romanNumeral = /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV)$/;
// A colon, dash, question or exclamation mark starts a subtitle whose first word is capitalized.
const subtitleBreak = /[:?!—–]$/u;

function splitCore(text) {
  const [, lead, core, trail] = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(text);
  return { lead, core, trail };
}
function shape(core) {
  const letters = core.replace(/\P{L}/gu, '');
  if (!letters) return 'none';
  if (/\p{N}/u.test(core)) return 'alphanumeric';
  if (letters === letters.toLowerCase()) return 'lower';
  if (letters === letters.toUpperCase()) return letters.length > 1 ? 'upper' : 'capitalized';
  return /^\p{Lu}\p{Ll}*$/u.test(letters) ? 'capitalized' : 'mixed';
}
function capitalize(word) {
  const lower = word.toLowerCase();
  return lower.replace(/\p{L}/u, letter => letter.toUpperCase());
}

// Cases one word (or one hyphen/slash part of a word). Never adds, removes or reorders characters.
function caseWord(core, { edge, shouting }) {
  const key = core.toLowerCase(), kind = shape(core);
  if (terms.has(key)) return terms.get(key);
  if (uppercaseOnly.has(key) && kind === 'upper') return uppercaseOnly.get(key);
  // Digits (3D, 5G) or deliberate mixed case (eLearning, SmartHome) are left exactly as written.
  if (kind === 'none' || kind === 'alphanumeric' || kind === 'mixed') return core;
  if (minorWords.has(key) && !edge) return key;
  if (kind === 'upper') {
    // In a mixed-case title an uppercase word is an intentional acronym. In an all-caps title
    // only structural evidence keeps it uppercase: Roman numerals or no vowels (LSTM, CNN).
    if (!shouting || romanNumeral.test(core) || !/[aeiouy]/iu.test(core)) return core;
  }
  return capitalize(core);
}

function caseToken(token, options) {
  const { lead, core, trail } = splitCore(token);
  if (terms.has(core.toLowerCase())) return lead + terms.get(core.toLowerCase()) + trail;
  // Hyphenated and slash-joined compounds: later parts follow the minor-word rule.
  const parts = core.split(/([-/–—])/u);
  return lead + parts.map((part, i) => {
    if (i % 2) return part;
    const inner = splitCore(part);
    const edge = i === 0 ? options.edge : /[—–]/u.test(parts[i - 1]);
    return inner.lead + caseWord(inner.core, { ...options, edge }) + inner.trail;
  }).join('') + trail;
}

// Deterministic academic Title Case. No AI: dictionary entries keep their canonical spelling,
// and the result differs from the input only in letter case.
function toTitleCase(title) {
  if (typeof title !== 'string' || !title.trim()) return { text: title, changed: false };
  const pieces = title.split(/(\s+)/u);
  const words = pieces.map((piece, index) => ({ piece, index })).filter(({ piece }) => piece && !/^\s+$/u.test(piece));
  const output = new Map();

  for (let i = 0; i < words.length; i++) {
    const phrase = phrases.find(({ key }) => key.every((part, j) => splitCore(words[i + j]?.piece || '').core.toLowerCase() === part));
    if (!phrase) continue;
    phrase.words.forEach((word, j) => {
      const { lead, trail } = splitCore(words[i + j].piece);
      output.set(words[i + j].index, lead + word + trail);
    });
    i += phrase.words.length - 1;
  }

  // A title is "shouting" when most of its ordinary words are written entirely in uppercase.
  const ordinary = words.filter(({ index, piece }) => !output.has(index) && !terms.has(splitCore(piece).core.toLowerCase()))
    .map(({ piece }) => shape(splitCore(piece).core)).filter(kind => kind !== 'none' && kind !== 'alphanumeric');
  const shouting = ordinary.length > 0 && ordinary.filter(kind => kind === 'upper').length / ordinary.length >= .6;
  const lettered = words.filter(({ piece }) => /\p{L}/u.test(piece));
  const first = lettered[0]?.index, last = lettered.at(-1)?.index;

  let afterBreak = false;
  for (const { piece, index } of words) {
    if (!output.has(index)) {
      const edge = index === first || index === last || afterBreak;
      output.set(index, /\p{L}/u.test(piece) ? caseToken(piece, { edge, shouting }) : piece);
    }
    afterBreak = subtitleBreak.test(piece) || /^[-–—]+$/u.test(piece) || (!/\p{L}/u.test(piece) && afterBreak);
  }
  const text = pieces.map((piece, index) => output.get(index) ?? piece).join('');
  // Safety net: only letter case may change; otherwise keep the extracted title untouched.
  if (text.length !== title.length || text.toLowerCase() !== title.toLowerCase()) return { text: title, changed: false };
  return { text, changed: text !== title };
}

module.exports = { toTitleCase };
