import wasmUrl from 'highs/runtime?url';
import { solveModel } from './solver.js';

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ result: await solveModel(data, { locateFile: () => wasmUrl }) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
