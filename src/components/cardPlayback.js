import { useEffect, useRef, useState } from 'react';

// Client-only arbitration for the seven Explore illustrations; no service/state storage.
export function createAnimationQueue(canRun = () => true) {
  const entries=new Set();let active=null,serial=0;
  function refresh(){
    const eligible=[...entries].filter(e=>e.visible&&e.want);
    const manual=eligible.filter(e=>e.ticket).sort((a,b)=>b.ticket-a.ticket)[0];
    const next=canRun()?(manual||(eligible.includes(active)?active:eligible[0])||null):null;
    if(next===active)return;
    if(active){active.active=false;active.onActive(false);}
    active=next;
    if(active){active.active=true;active.onActive(true);}
  }
  return {
    add(entry){entries.add(entry);refresh();return()=>{entries.delete(entry);refresh();};},
    update(entry,patch){Object.assign(entry,patch);refresh();},
    request(entry){entry.ticket=++serial;entry.want=true;refresh();},
    refresh,
    get size(){return entries.size;}
  };
}
const queue=createAnimationQueue(()=>!document.hidden&&!document.querySelector('dialog[open]'));
let stopEnvironment=null;
function observeEnvironment(){
  if(stopEnvironment)return;
  const refresh=()=>queue.refresh();
  document.addEventListener('visibilitychange',refresh);
  const observer=new MutationObserver(refresh);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  stopEnvironment=()=>{document.removeEventListener('visibilitychange',refresh);observer.disconnect();stopEnvironment=null;};
}
function sufficientlyVisible(node,minimum=.45){
  if(!node?.isConnected)return false;
  const r=node.getBoundingClientRect();
  const area=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0))*Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
  return r.width*r.height>0&&area/(r.width*r.height)>=minimum;
}

export function useCardPlayback(nodeRef,total){
  const [elapsed,setElapsed]=useState(0),[playing,setPlaying]=useState(false),[started,setStarted]=useState(false),[runId,setRunId]=useState(0);
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const entryRef=useRef(null),position=useRef(0),lastTick=useRef(null);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const entry={visible:false,want:false,active:false,intent:'idle',autoTriggered:false,ticket:0,onActive:value=>{
      lastTick.current=null;if(value)setStarted(true);setPlaying(value);
    }};
    entryRef.current=entry;observeEnvironment();const remove=queue.add(entry);
    const visibility=()=>{
      const visible=sufficientlyVisible(nodeRef.current,entry.intent==='manual'?.01:.45);
      if(sufficientlyVisible(nodeRef.current)&&!media.matches&&!entry.autoTriggered){entry.autoTriggered=true;entry.intent='auto';entry.want=true;}
      queue.update(entry,{visible});
    };
    const preference=()=>{setReduced(media.matches);if(media.matches){entry.intent='paused';entry.want=false;queue.refresh();}else visibility();};
    media.addEventListener('change',preference);
    const observer=new IntersectionObserver(visibility,{threshold:[0,.01,.2,.45,.6,1]});observer.observe(nodeRef.current);visibility();
    return()=>{observer.disconnect();media.removeEventListener('change',preference);remove();entryRef.current=null;if(!queue.size)stopEnvironment?.();};
  },[nodeRef]);
  useEffect(()=>{
    if(!playing)return;
    let frame;
    const tick=now=>{
      const entry=entryRef.current;if(!entry?.active)return;
      if(lastTick.current!==null)position.current=Math.min(total,position.current+(now-lastTick.current)/1000);
      lastTick.current=now;setElapsed(position.current);
      if(position.current>=total){entry.intent='ended';queue.update(entry,{want:false});}
      else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,total]);
  function toggle(){
    const entry=entryRef.current;if(!entry)return;
    if(entry.active){entry.intent='paused';queue.update(entry,{want:false});return;}
    if(position.current>=total){position.current=0;setElapsed(0);setRunId(v=>v+1);}
    entry.autoTriggered=true;entry.intent='manual';entry.visible=sufficientlyVisible(nodeRef.current,.01);queue.request(entry);
  }
  function seek(value){
    const entry=entryRef.current;if(!entry)return;
    position.current=Math.max(0,Math.min(total,value));setElapsed(position.current);setStarted(true);entry.autoTriggered=true;entry.intent='paused';queue.update(entry,{want:false});
  }
  return {elapsed,playing,started,reduced,runId,toggle,seek};
}
