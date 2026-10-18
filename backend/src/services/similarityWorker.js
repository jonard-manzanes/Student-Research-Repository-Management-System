const { parentPort, workerData } = require('node:worker_threads');
const { passages } = require('./similarityAlgorithm');
parentPort.on('message', ({ id, source }) => {
  try { parentPort.postMessage({ id, result: passages(workerData.target, source) }); }
  catch { parentPort.postMessage({ id, error: 'Passage comparison failed.' }); }
});
