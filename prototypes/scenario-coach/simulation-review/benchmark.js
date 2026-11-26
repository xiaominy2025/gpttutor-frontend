import { benchmarkModel, measure } from './benchmark-model.js';

const result = document.querySelector('pre');
const run = document.querySelector('button');

async function observe(work) {
  const interval = 20;
  let last = performance.now();
  let callbacks = 0;
  let maxDelay = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    maxDelay = Math.max(maxDelay, now - last - interval);
    last = now;
    callbacks++;
  }, interval);
  const start = performance.now();
  try {
    const metrics = await work();
    const wallMs = performance.now() - start;
    await new Promise(resolve => setTimeout(resolve, 2 * interval));
    return { ...metrics, wallMs, maxTimerDelayMs: maxDelay, timerCallbacks: callbacks };
  } finally { clearInterval(timer); }
}

function inWorker(model, count) {
  const worker = new Worker(new URL('./benchmark-worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data.result);
    worker.onerror = event => reject(Error(event.message));
    worker.postMessage({ model, count });
  }).finally(() => worker.terminate());
}

run.addEventListener('click', async () => {
  run.disabled = true;
  result.textContent = 'Running…';
  try {
    const cases = [];
    for (const [branches, count] of [[25, 100], [25, 1000], [250, 100], [250, 1000]]) {
      const model = benchmarkModel(branches);
      const main = await observe(() => measure(model, count));
      const worker = await observe(() => inWorker(model, count));
      cases.push({ count, main, worker });
    }
    result.textContent = JSON.stringify({ browser: navigator.userAgent, cases }, null, 2);
  } catch (failure) {
    result.textContent = 'Error: ' + failure.message;
  } finally {
    run.disabled = false;
  }
});
