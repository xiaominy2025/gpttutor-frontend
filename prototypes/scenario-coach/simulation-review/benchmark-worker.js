import { measure } from './benchmark-model.js';

self.onmessage = ({ data: { model, count } }) => {
  try { self.postMessage({ result: measure(model, count) }); }
  catch (failure) { self.postMessage({ error: failure.message }); }
};
