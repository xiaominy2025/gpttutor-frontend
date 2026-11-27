import React, { useState } from 'react';
import { formatExcelValue } from '../excel-display.js';
import { expectedOutcome, summarize } from './outcomes.js';
import { outcomeDomain } from './result-exploration.js';
import { economicDisplay } from './presentation.js';

export function ConfidenceInput({coverage,onChange,disabled=false,id,label='Confidence level'}) {
  const [draft,setDraft]=useState(null);
  const valid=text=>/^\d+$/.test(text) && Number(text)>=50 && Number(text)<=99;
  return <div className="confidence-input">
    <button type="button" aria-label={'Decrease '+label.toLowerCase()} disabled={disabled||coverage<=50}
      onClick={()=>{setDraft(null);onChange(coverage-1);}}>−</button>
    <div><input id={id} aria-label={label} type="number" min="50" max="99" step="1" disabled={disabled}
      aria-invalid={draft!==null&&!valid(draft)} value={draft??coverage} onBlur={()=>setDraft(null)}
      onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
      onChange={event=>{const text=event.target.value;setDraft(text);if(valid(text))onChange(Number(text));}}/><span>%</span></div>
    <button type="button" aria-label={'Increase '+label.toLowerCase()} disabled={disabled||coverage>=99}
      onClick={()=>{setDraft(null);onChange(coverage+1);}}>+</button>
  </div>;
}

export function decisionRows(series,coverage) {
  return series?.length && series.every(({invalid})=>!invalid) ? series.map(({value,outcomes})=>({
    value,mean:expectedOutcome(outcomes),...summarize(outcomes,coverage,null,'max'),
  })) : null;
}

export function DecisionConfidenceChart({rows,original,selected,coverage,outputLabel,decisionLabel,outputFormat,decisionFormat}) {
  const xAxis=outcomeDomain(rows[0].value,rows.at(-1).value);
  const min=Math.min(...rows.map(row=>Math.min(row.low,row.mean)));
  const max=Math.max(...rows.map(row=>Math.max(row.high,row.mean)));
  const axis=outcomeDomain(min,max);
  const x=value=>74+xAxis.position(value)*350;
  const y=value=>163-axis.position(value)*118;
  const outcome=value=>economicDisplay(value,outputFormat);
  const decision=value=>Number.isInteger(value) && Math.abs(value)<1000 && !/[%$€£¥]/.test(decisionFormat??'')
    ? String(value) : economicDisplay(value,decisionFormat);
  const coordinate=(row,key)=>x(row.value)+','+y(row[key]);
  const band=[...rows.map(row=>coordinate(row,'high')),...rows.slice().reverse().map(row=>coordinate(row,'low'))];
  const highlights=original===selected?[original]:[original,selected];
  const label=value=>value===original && value===selected ? 'Original and selected' : value===original ? 'Original' : 'Selected';
  const otherTicks=rows.filter(row=>!highlights.includes(row.value)&&highlights.every(value=>Math.abs(x(row.value)-x(value))>36))
    .filter((row,i,all)=>!i || x(row.value)-x(all[i-1].value)>36);
  return <figure className="simulation-decision-chart">
    <figcaption>{outputLabel} · {coverage}% central range</figcaption>
    <svg viewBox="0 0 490 236" role="img" aria-label="Expected outcomes and central percentile ranges at evaluated decisions">
      <polygon className="decision-comparison-band" points={band.join(' ')}/>
      {min<=0&&max>=0&&<line className="decision-comparison-zero" x1="74" x2="424" y1={y(0)} y2={y(0)}/>}
      <path className="axis" fill="none" stroke="#829eac" d="M74 45V163H424"/>
      <polyline className="decision-comparison-mean" points={rows.map(row=>coordinate(row,'mean')).join(' ')}/>
      {[...new Set([min,min/2+max/2,max])].map(value=><text key={value} x="67" y={y(value)+4} textAnchor="end">{outcome(value)}</text>)}
      {rows.map(row=>{
        const style=row.value===original ? row.value===selected?'coincident':'original' : row.value===selected?'selected':'other';
        const labelText=decision(row.value)+': expected '+formatExcelValue(row.mean,outputFormat)+', lower '+
          formatExcelValue(row.low,outputFormat)+', upper '+formatExcelValue(row.high,outputFormat);
        return <g key={row.value} className={'decision-point '+style} tabIndex={0} aria-label={labelText} data-tooltip={labelText}
          data-value={row.value} data-mean={row.mean} data-low={row.low} data-high={row.high}>
          <title>{labelText}</title>
          <line x1={x(row.value)} x2={x(row.value)} y1={y(row.low)} y2={y(row.high)}/>
          <circle cx={x(row.value)} cy={y(row.mean)} r={style==='other'?3:5}/>
          {otherTicks.includes(row)&&<text x={x(row.value)} y="183" textAnchor="middle">{decision(row.value)}</text>}
        </g>;
      })}
      {highlights.map((value,i)=><text key={value} className={'decision-tick '+(i?'selected':'original')}
        x={x(value)} y={i&&Math.abs(x(value)-x(original))<58?204:183} textAnchor="middle">{decision(value)}</text>)}
      <text x="249" y="228" textAnchor="middle">{decisionLabel}</text>
    </svg>
    <div className="decision-comparison-highlights">{highlights.map(value=>{
      const row=rows.find(item=>item.value===value);
      return <div key={value} className={value===original?'original':'selected'}>
        <strong>{label(value)} · {decision(value)}</strong>
        <span>Expected {outcome(row.mean)}</span>
        <span>{outcome(row.low)} to {outcome(row.high)}</span>
      </div>;
    })}</div>
    <p className="note">Lines and shading guide comparison between evaluated decisions.</p>
  </figure>;
}
