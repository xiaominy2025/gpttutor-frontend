export function solveModel(model) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error('The optimization solver could not start.'));
    };
    worker.postMessage(model);
  });
}
