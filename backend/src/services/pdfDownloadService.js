const storage = require('./r2Service');
const { failure } = require('./pdfTextService');
async function download(source, { timeoutMs = 30000 } = {}) {
  const controller = new AbortController(); let body, timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort(); body?.destroy?.();
      reject(failure('Downloading the manuscript PDF timed out. Please retry the grammar check.', 503));
    }, timeoutMs);
  });
  const read = async () => {
    const object = source.objectKey
      ? await storage.getObjectByKey(source.objectKey, { abortSignal: controller.signal })
      : await storage.getPdfObject(source.fileUrl, { abortSignal: controller.signal });
    body = object.Body;
    if (controller.signal.aborted) { body?.destroy?.(); throw failure('Downloading the manuscript PDF timed out. Please retry the grammar check.', 503); }
    if (!body) throw failure('The manuscript PDF is unavailable.', 404);
    const chunks = []; let size = 0;
    for await (const chunk of body) {
      size += chunk.length;
      if (size > 50 * 1024 * 1024) { body.destroy?.(); throw failure('The PDF must be 50 MB or smaller.', 400); }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  try { return await Promise.race([read(), timeout]); }
  finally { clearTimeout(timer); }
}
module.exports = { download };
