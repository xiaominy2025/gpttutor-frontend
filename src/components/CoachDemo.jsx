import { useEffect, useRef, useState } from 'react';
import { PlayCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import './CoachDemo.css';

export function CoachDemoButton({ coach, demo, onWatch }) {
  return <button type="button" className="engent-demo-watch" aria-haspopup="dialog"
    aria-label={`Watch ${coach.name} demo, ${demo.durationLabel}`}
    onClick={event=>onWatch(demo,event.currentTarget)}>
    <PlayCircleIcon aria-hidden="true" /><span>Watch Coach Demo</span>
    <span className="engent-demo-duration" aria-hidden="true">{demo.durationLabel}</span>
  </button>;
}

// Mounted only for the selected demo; no six-player preload or third-party embed.
export function CoachDemoDialog({ demo, trigger, onDismiss }) {
  const dialog=useRef(null),video=useRef(null),closeButton=useRef(null),transcript=useRef(null);
  const [autoplayBlocked,setAutoplayBlocked]=useState(false);
  const [playing,setPlaying]=useState(false),[loading,setLoading]=useState(true),[mediaError,setMediaError]=useState(false);
  useEffect(()=>{
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    dialog.current.showModal();closeButton.current.focus();
    const media=video.current;let disposed=false;
    // Explicit Watch action opened this player. Keep sound; never use muted autoplay.
    try{media.play()?.then(()=>{if(disposed)media.pause();}).catch(()=>{if(!disposed)setAutoplayBlocked(true);});}catch{setAutoplayBlocked(true);}
    const pauseWhenHidden=()=>{if(document.hidden)media.pause();};
    document.addEventListener('visibilitychange',pauseWhenHidden);
    return ()=>{
      disposed=true;media.pause();document.removeEventListener('visibilitychange',pauseWhenHidden);
      document.body.style.overflow=previousOverflow;
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
    };
  },[trigger]);
  function close(){video.current?.pause();dialog.current.close();}
  function playManually(){
    const media=video.current;if(!media)return;
    if(media.error||mediaError)media.load();
    setMediaError(false);setLoading(true);
    // A fresh, explicit gesture for browsers/in-app players that refuse the initial attempt.
    try{media.play()?.catch(()=>{setLoading(false);setAutoplayBlocked(true);});}
    catch{setLoading(false);setAutoplayBlocked(true);}
  }
  function containFocus(event){
    if(event.key!=='Tab')return;
    if(event.shiftKey&&document.activeElement===closeButton.current){event.preventDefault();transcript.current.focus();}
    else if(!event.shiftKey&&document.activeElement===transcript.current){event.preventDefault();closeButton.current.focus();}
  }
  return <dialog ref={dialog} className="engent-demo-dialog" aria-labelledby="engent-demo-title" aria-describedby="engent-demo-summary"
    onClose={onDismiss} onCancel={event=>{event.preventDefault();close();}} onKeyDown={containFocus}
    onClick={event=>{if(event.target!==dialog.current)return;const r=dialog.current.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}}>
    <header className="engent-demo-heading"><div><p className="engent-demo-eyebrow">Engent Labs · Coach Demo</p><h2 id="engent-demo-title">{demo.name}</h2></div>
      <button ref={closeButton} type="button" className="engent-demo-close" aria-label="Close Coach Demo" onClick={close}><XMarkIcon aria-hidden="true" /></button>
    </header>
    <p id="engent-demo-summary">{demo.benefit}<span>{demo.durationLabel} · English captions included</span></p>
    {autoplayBlocked&&<p className="engent-demo-play-notice" role="status">Playback did not start automatically. Press Play in the video controls.</p>}
    <div className="engent-demo-video"><video ref={video} controls playsInline preload="none" poster={demo.poster} tabIndex={0} onPlay={()=>setAutoplayBlocked(false)} onPlaying={()=>{setPlaying(true);setLoading(false);setMediaError(false);}} onPause={()=>setPlaying(false)} onLoadedData={()=>setLoading(false)} onWaiting={()=>setLoading(true)} onError={()=>{setMediaError(true);setLoading(false);setPlaying(false);}} aria-label={`${demo.name} demonstration`}>
      <source src={demo.src} type="video/mp4" onError={()=>{setMediaError(true);setLoading(false);setPlaying(false);}} />Your browser does not support this video. Please use the transcript below.
    </video></div>
    {demo.recoveryControls&&<section className="engent-demo-recovery" aria-label="Video playback options">
      {mediaError?<p role="status">The video could not load in this player. Try Play video or open the video directly.</p>:loading&&!autoplayBlocked?<p role="status">Loading video…</p>:null}
      <div>{!playing&&<button type="button" onClick={playManually}>Play video</button>}<a href={demo.src} target="_blank" rel="noopener">Open video directly<span className="sr-only"> (opens a new tab)</span></a></div>
    </section>}
    <footer><span>Watch at your own pace. Your place on Explore is preserved.</span><a ref={transcript} href={demo.transcript} target="_blank" rel="noopener">Read transcript<span className="sr-only"> (opens a new tab)</span></a></footer>
  </dialog>;
}
