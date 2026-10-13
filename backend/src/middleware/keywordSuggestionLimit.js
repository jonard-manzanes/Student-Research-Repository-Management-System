const windowMs = 10 * 60 * 1000;
function createSuggestionLimit(feature = 'keyword') {
  const requests = new Map();
  return function suggestionLimit(req, res, next) {
    const now = Date.now();
    for (const [id, record] of requests) if (record.expires <= now && !record.busy) requests.delete(id);
    const key = String(req.user.id);
    const record = requests.get(key) || { count: 0, expires: now + windowMs, busy: false };
    if (record.busy || record.count >= 5) {
      res.setHeader('Retry-After', record.busy ? '30' : String(Math.max(1, Math.ceil((record.expires - now) / 1000))));
      return res.status(429).json({ success: false, message: `Please wait before requesting more ${feature} suggestions (5 requests per 10 minutes).` });
    }
    record.count++; record.busy = true; requests.set(key, record);
    const release = () => { record.busy = false; };
    res.once('finish', release); res.once('close', release);
    next();
  };
}
module.exports = createSuggestionLimit();
module.exports.createSuggestionLimit = createSuggestionLimit;
