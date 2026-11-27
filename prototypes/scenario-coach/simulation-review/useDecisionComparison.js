import { useEffect, useRef, useState } from 'react';
import { validateSimulationWorkload } from './simulation-engine.js';

export function useDecisionComparison({ request, baseline, decision, values, paused }) {
  const cache = useRef(new Map());
  const worker = useRef(null);
  const [progress, setProgress] = useState(null);
  const [status, setStatus] = useState('');
  const [, changed] = useState(0);
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify(values);

  useEffect(() => {
    cache.current.clear();
    if (baseline?.series[0] && baseline.series[0].invalid === 0) cache.current.set(baseline.series[0].value,baseline.series[0]);
    changed(n=>n+1);
  }, [request, baseline]);

  useEffect(() => {
    setStatus('');
    setProgress(null);
    if (!baseline || paused || !decision) return;
    let active;
    const timer = setTimeout(() => {
      try {
        const wanted = JSON.parse(key);
        const formulas = request.sheets.reduce((n,sheet)=>n+Object.values(sheet.cells).filter(cell=>cell.formula!==undefined).length,0);
        validateSimulationWorkload(formulas,request.uncertainties.length,wanted.length,request.draws);
        const missing = wanted.filter(value=>!cache.current.has(value));
        if (!missing.length) return;
        active = new Worker(new URL('./simulation-worker.js',import.meta.url),{type:'module'});
        worker.current = active;
        setProgress(0);
        const finish = ({result,error}) => {
          if (worker.current!==active) return;
          active.terminate();
          worker.current=null;
          setProgress(null);
          if (error) setStatus(error);
          if (result) {
            for (const entry of result.series) {
              if (cache.current.size>=32) {
                const stale=[...cache.current.keys()].find(value=>!wanted.includes(value));
                if (stale!==undefined) cache.current.delete(stale);
              }
              cache.current.set(entry.value,entry);
            }
            changed(n=>n+1);
          }
        };
        active.onmessage = ({data}) => {
          if (worker.current!==active) return;
          if (data.completed!==undefined) setProgress(data.completed);
          else finish(data);
        };
        active.onerror=()=>finish({error:'The browser could not compare these alternatives.'});
        active.postMessage({...request, decision, alternatives:missing});
      } catch (error) {
        active?.terminate();
        worker.current=null;
        setProgress(null);
        setStatus(error.message);
      }
    },120);
    return () => {
      clearTimeout(timer);
      active?.terminate();
      if (worker.current===active) worker.current=null;
    };
  }, [request,baseline,decision,key,paused,retry]);

  const series = values.map(value=>cache.current.get(value));
  const result = baseline && !paused && !status && series.every(Boolean) ? {...baseline,series} : null;
  function cancel(){
    worker.current?.terminate();
    worker.current=null;
    setProgress(null);
    setStatus('Comparison canceled.');
  }
  return {result,progress,status,cancel,retry:()=>setRetry(n=>n+1)};
}
