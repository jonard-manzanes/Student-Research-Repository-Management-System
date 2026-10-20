const { parentPort, workerData } = require('node:worker_threads');
const { formatExtractedMetadata } = require('./pdfMetadataFormattingService');
require('./pdfMetadataService').extractPdfMetadata(Buffer.from(workerData)).then(formatExtractedMetadata).then(
  result => parentPort.postMessage({ result }),
  () => parentPort.postMessage({ error: 'The PDF could not be extracted. Reselect the file and retry.' }),
);
