import { runSimulation } from './simulation-engine.js';

self.onmessage = ({ data }) => {
  try {
    const result = runSimulation(data, completed => self.postMessage({ completed }));
    for (const series of result.series) {
      // Keep trial order in the engine. The results view needs sorted values only.
      if (series.invalid) delete series.outcomes;
      else series.outcomes.sort();
    }
    self.postMessage({ result }, result.series.flatMap(({ outcomes }) => outcomes ? [outcomes.buffer] : []));
  } catch (failure) {
    self.postMessage({ error: failure.message });
  }
};
