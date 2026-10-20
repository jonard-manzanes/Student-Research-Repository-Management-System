const { parentPort, workerData } = require('node:worker_threads');
require('./pdfMetadataService').extractPdfMetadata(Buffer.from(workerData)).then(
  result => parentPort.postMessage({ result }),
  () => parentPort.postMessage({ error: 'The PDF could not be extracted. Reselect the file and retry.' }),
);
