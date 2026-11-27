import { probabilityDisplay } from './presentation.js';

export function managementInsights({evidence,format,alternative,curves,comparisonSelection,targetCustom,targetLikelihood,performanceReferences}) {
  const {output,decision,coverage,target}=evidence;
  const row=evidence.alternatives[evidence.selected];
  const original=decision ? 'With '+decision+' set to '+(performanceReferences?.decision??alternative(row.value))+', expected ' : 'For the configured model, expected ';
  const targetSentence=target===null ? '' : performanceReferences?.target ? ' '+performanceReferences.target : ' The estimated chance of reaching at least '+
    (targetCustom ? 'the '+format(target)+' target' : 'the expected '+output+' of '+format(target))+
    ' is '+probabilityDisplay(targetLikelihood)+'.';
  const performance=original+output+' is '+(performanceReferences?.mean??format(row.mean))+'.'+targetSentence+
    ' The central '+(performanceReferences?.coverage??coverage+'%')+' of outcomes ranges from '+(performanceReferences?.low??format(row.low))+' to '+(performanceReferences?.high??format(row.high))+'.';
  const strongest=curves?.[0], second=curves?.[1];
  let uncertainties='Economic-impact sensitivity is unavailable for the current model.';
  if(strongest){
    uncertainties=strongest.spread===0 ? 'The evaluated endpoints show no difference in '+output+' for any mapped uncertainty.' :
      strongest.variable.title+' has the largest difference in '+output+' between its evaluated endpoints: '+
      format(strongest.min)+' to '+format(strongest.max)+' (a spread of '+format(strongest.spread)+').'+
      (second?.spread>0 ? ' '+second.variable.title+' follows with a spread of '+format(second.spread)+'.' : '');
  }
  let alternatives='Map a decision input to compare alternatives.';
  if(comparisonSelection){
    const {original,selected,rows,coverage,pending}=comparisonSelection;
    const originalValue=alternative(original), selectedValue=alternative(selected);
    const a=rows?.find(row=>row.value===original), b=rows?.find(row=>row.value===selected);
    if (original===selected) alternatives=decision+' remains at '+originalValue+'. Move the dial to compare a different decision.';
    else if (pending) alternatives='The comparison for '+decision+' at '+selectedValue+' is still being evaluated.';
    else if (!a||!b) alternatives='A completed comparison for '+decision+' at '+selectedValue+' is unavailable.';
    else {
      const change=(a,b)=>a===b ? 'stays at '+format(a) : (b>a?'rises':'falls')+' by '+format(Math.abs(b-a))+' to '+format(b);
      const oldWidth=a.high-a.low, newWidth=b.high-b.low;
      alternatives='Moving '+decision+' from '+originalValue+' to '+selectedValue+', expected '+output+' '+change(a.mean,b.mean)+
        '. At '+coverage+'% coverage, the lower end '+change(a.low,b.low)+' and the upper end '+change(a.high,b.high)+'.'+
        (oldWidth===newWidth ? '' : ' The range '+(newWidth>oldWidth?'widens':'narrows')+' by '+format(Math.abs(newWidth-oldWidth))+'.');
    }
  }
  return {findings:[performance,uncertainties,alternatives].map(text=>[{text}])};
}
