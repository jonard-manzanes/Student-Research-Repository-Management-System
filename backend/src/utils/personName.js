/** Capitalize each name part, including hyphenated and apostrophe-separated parts. */
function capitalizePersonName(value) {
  return value.trim().toLowerCase().replace(/\p{L}[\p{L}\p{M}]*/gu, part =>
    part[0].toUpperCase() + part.slice(1)
  );
}

module.exports = { capitalizePersonName };
