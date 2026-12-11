/** Capitalize each name part, including hyphenated and apostrophe-separated parts. */
function capitalizePersonName(value) {
  return value.trim().toLowerCase().replace(/\p{L}[\p{L}\p{M}]*/gu, part =>
    part[0].toUpperCase() + part.slice(1)
  );
}

const suffixes = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v']);
const surnameParticles = new Set(['da', 'de', 'del', 'dela', 'der', 'di', 'dos', 'das', 'la', 'las', 'le', 'mc', 'mac', 'san', 'st', 'van', 'von']);

function formatPersonName(value) {
  const capitalized = capitalizePersonName(value);
  if (!capitalized) return '';
  const words = capitalized.replace(/[,_]/gu, ' ').replace(/\s+/gu, ' ').trim().split(' ').filter(Boolean);
  if (words.length < 2) return words[0] || '';

  let suffix = '';
  if (suffixes.has(words.at(-1).toLowerCase())) {
    suffix = words.pop();
  }

  let surnameStart = words.length - 1;
  if (surnameStart > 1 && surnameParticles.has(words[surnameStart - 1].toLowerCase())) surnameStart--;

  const firstNames = [words[0]];
  const middle = words.slice(1, surnameStart);
  const initialIndexes = middle
    .map((part, index) => (/^[A-Za-z]\.?$/.test(part) ? index : -1))
    .filter(index => index >= 0);
  const leadingFirstNames = initialIndexes.length
    ? middle.slice(0, initialIndexes[0])
    : middle;
  firstNames.push(...leadingFirstNames);
  const middleInitials = initialIndexes.map(index =>
    `${middle[index].replace('.', '').toUpperCase()}.`,
  );
  const surname = words.slice(surnameStart).join(' ');
  return [...firstNames, ...middleInitials, surname, suffix].filter(Boolean).join(' ');
}

module.exports = { capitalizePersonName, formatPersonName };
