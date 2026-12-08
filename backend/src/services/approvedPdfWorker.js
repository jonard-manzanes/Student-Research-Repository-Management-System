const { parentPort, workerData } = require('node:worker_threads');
require('./approvedPdfService').embed(Buffer.from(workerData.buffer), workerData.url)
  .then(buffer => parentPort.postMessage({ buffer }))
  .catch(error => parentPort.postMessage({ error: error.message, statusCode: error.statusCode || 422 }));
