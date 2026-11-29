import { useLayoutEffect, useRef, useState } from 'react';

const original={share:.45,extra:0,height:null};
const dividerWidth=14;
const minimumConfiguration=260;
const minimumWorksheet=320;
const edgeGap=12;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

export function useModelLayout(bookId) {
  const workspace=useRef(null);
  const gesture=useRef(null);
  const scrollAnchor=useRef(null);
  const [layout,setLayout]=useState(original);
  const [space,setSpace]=useState({width:0,extra:0});

  useLayoutEffect(()=>{
    const element=workspace.current;
    if (!element) return;
    setLayout(original);
    function measure() {
      const box=element.getBoundingClientRect();
      const extra=Math.max(0,document.documentElement.clientWidth-box.right-edgeGap);
      setSpace(prior=>prior.width===box.width && prior.extra===extra ? prior : {width:box.width,extra});
    }
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(document.documentElement);
    return ()=>observer.disconnect();
  },[bookId]);

  useLayoutEffect(()=>{
    const sheet=workspace.current?.querySelector('.workspace-output .sheet-scroll');
    const anchor=scrollAnchor.current;
    if (sheet && anchor?.sheet===sheet) {
      sheet.scrollLeft=anchor.left;
      sheet.scrollTop=anchor.top;
      if (layout===original) scrollAnchor.current=null;
    }
  },[layout,space]);

  const width=Math.max(1,space.width-dividerWidth);
  const extra=Math.min(layout.extra,space.extra);
  const left=clamp(layout.share*width,minimumConfiguration,Math.max(minimumConfiguration,width+extra-minimumWorksheet));
  const style=space.width ? {'--model-extra':extra+'px','--model-configuration-width':left+'px',
    '--model-height':layout.height==null ? undefined : layout.height+'px'} : {};

  function rememberScroll() {
    const sheet=workspace.current?.querySelector('.workspace-output .sheet-scroll');
    if (!sheet) return;
    const prior=scrollAnchor.current;
    const intended=(value,max,previous)=>prior?.sheet===sheet &&
      value>=max-1 && previous>value ? previous : value;
    scrollAnchor.current={sheet,left:intended(sheet.scrollLeft,sheet.scrollWidth-sheet.clientWidth,prior?.left),
      top:intended(sheet.scrollTop,sheet.scrollHeight-sheet.clientHeight,prior?.top)};
  }

  function reset() {
    rememberScroll();
    setLayout(original);
  }

  function resetDivider() {
    rememberScroll();
    setLayout(current=>({...current,share:original.share}));
  }

  function setDivider(pixels) {
    const next=clamp(pixels,minimumConfiguration,Math.max(minimumConfiguration,width+extra-minimumWorksheet));
    setLayout(current=>({...current,share:next/width}));
  }

  function pointer(kind) {
    return {
      onPointerDown:event=>{
        if (event.button!==0) return;
        rememberScroll();
        const row=event.currentTarget.closest('[data-group="model"]');
        gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,left,extra,
          height:row.getBoundingClientRect().height,
          minHeight:parseFloat(getComputedStyle(row.querySelector('.workspace-output')).minHeight)||240};
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove:event=>{
        const start=gesture.current;
        if (!start || start.id!==event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const dx=event.clientX-start.x;
        if (kind==='divider') { setDivider(start.left+dx); return; }
        const nextExtra=clamp(start.extra+dx,Math.max(0,start.left+minimumWorksheet-width),space.extra);
        setLayout(current=>({...current,extra:nextExtra,
          height:Math.max(start.minHeight,start.height+event.clientY-start.y)}));
      },
      onLostPointerCapture:()=>{gesture.current=null;},
    };
  }

  function dividerKeys(event) {
    if (!['Home','ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.key==='Home') resetDivider();
    else {
      rememberScroll();
      setDivider(left+(event.key==='ArrowLeft' ? -24 : 24));
    }
  }

  function cornerKeys(event) {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    rememberScroll();
    const row=event.currentTarget.closest('[data-group="model"]');
    const vertical=event.key==='ArrowUp' || event.key==='ArrowDown';
    const step=event.key==='ArrowUp' || event.key==='ArrowLeft' ? -24 : 24;
    const minimumHeight=parseFloat(getComputedStyle(row.querySelector('.workspace-output')).minHeight)||240;
    setLayout(current=>vertical ? {...current,height:Math.max(minimumHeight,row.getBoundingClientRect().height+step)} :
      {...current,extra:clamp(extra+step,Math.max(0,left+minimumWorksheet-width),space.extra)});
  }

  return {workspace,style,reset,resetDivider,pointer,dividerKeys,cornerKeys,
    changed:layout.share!==original.share || layout.extra!==0 || layout.height!=null,
    dividerPercent:Math.round(left*100/(width+extra))};
}
