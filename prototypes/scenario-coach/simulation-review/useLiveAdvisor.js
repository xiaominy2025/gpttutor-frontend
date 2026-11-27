import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { advisorRoute, validLiveRequest, verifiedLiveResponse } from './live-advisor.js';

export function useLiveAdvisor(evidence, context) {
  const [available,setAvailable]=useState(false);
  const [advice,setAdvice]=useState(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const active=useRef(null);
  const key=evidence && JSON.stringify([evidence,context]);
  useEffect(()=>{
    if (!import.meta.env.DEV) return;
    const controller=new AbortController();
    fetch(advisorRoute,{signal:controller.signal}).then(response=>response.ok?response.json():null)
      .then(value=>{if (!controller.signal.aborted) setAvailable(value?.available===true);}).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  useLayoutEffect(()=>{
    setAdvice(null);
    setError('');
    setLoading(false);
    return ()=>{active.current?.abort(); active.current=null;};
  },[key]);

  async function generate() {
    if (!evidence || !available || active.current) return;
    const request={version:2, requestId:crypto.randomUUID(), evidence, context};
    if (!validLiveRequest(request)) {
      setError('The analytical context could not be prepared. Review the simulation and try again.');
      return;
    }
    const controller=new AbortController();
    active.current=controller;
    setLoading(true);
    setError('');
    setAdvice(null);
    try {
      const response=await fetch(advisorRoute,{method:'POST',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
      const value=await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw Error(value?.error ?? 'Live AI is unavailable.');
      const narrative=verifiedLiveResponse(value,request);
      if (!narrative) throw Error('The advice could not be verified against the current simulation.');
      setAdvice({key,narrative});
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (active.current===controller) {
        active.current=null;
        setLoading(false);
      }
    }
  }
  return {available,loading,error,generate,narrative:advice?.key===key?advice?.narrative:null};
}
