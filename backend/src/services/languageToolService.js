const { failure } = require('./pdfTextService');
const { setTimeout: delay } = require('node:timers/promises');
async function check(text, fetchApi = fetch) {
  const base = process.env.LANGUAGETOOL_URL?.replace(/\/$/, '');
  if (!base) throw failure('Grammar checking is not configured. Manuscript submission and review remain available.', 503);
  let url;
  try { url = new URL(base + '/v2/check'); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
  catch { throw failure('The LanguageTool server URL is invalid.', 503); }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchApi(url, { method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ text, language: 'en-US' }).toString() });
      if (!response.ok) {
        if (response.status >= 500 && attempt === 0) { await delay(250); continue; }
        throw failure('LanguageTool could not complete this check. Please try again.', 503);
      }
      const data = await response.json();
      if (!Array.isArray(data.matches) || data.warnings?.incompleteResults) throw failure('LanguageTool returned incomplete results. Please retry the check.', 502);
      return { matches: data.matches, version: data.software?.version || null };
    } catch (error) {
      if (error.statusCode) throw error;
      if (attempt === 0) { await delay(250); continue; }
      throw failure('LanguageTool is unavailable or timed out. You can continue submitting or reviewing the manuscript.', 503);
    }
  }
}
module.exports = { check };
