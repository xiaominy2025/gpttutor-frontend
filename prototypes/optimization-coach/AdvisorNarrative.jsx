import React from 'react';

export default function AdvisorNarrative({sections}) {
  return sections?.map(([heading,text])=><article key={heading}>
    {heading && <h3>{heading}</h3>}
    {text.trim().split(/\n\s*\n/).map((paragraph,index)=><p key={index}>
      {paragraph.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w))/).map((part,i)=>{
        if (i%2===0) return part;
        return part.startsWith('**') || part.startsWith('__')
          ? <strong key={i}>{part.slice(2,-2)}</strong>
          : <em key={i}>{part.slice(1,-1)}</em>;
      })}
    </p>)}
  </article>);
}
