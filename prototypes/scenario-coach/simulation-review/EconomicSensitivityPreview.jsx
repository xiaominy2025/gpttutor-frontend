import React, { useMemo } from 'react';
import { Tornado } from '../SensitivityPanel.jsx';
import { checkWorkbook } from '../workbook-state.js';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { economicSensitivity } from './economic-sensitivity.js';
import { economicDisplay } from './presentation.js';

export default function EconomicSensitivityPreview({sourceSheets, edits, mapping, distributions, scores}) {
  const model = useMemo(() => {
    try {
      const {current, engine, sheets} = checkWorkbook(sourceSheets, edits);
      const output = mapping.objective.cells[0];
      const format = sheets.find(({name})=>name===output.sheet)?.cells[output.cell]?.format;
      const inputs = mapping.variables.map(({input, label}) => ({
        input, key:keyOf(input), title:label && current.get(label) || addressOf(input), distribution:distributions[keyOf(input)],
      }));
      return {...economicSensitivity(engine, inputs, output), format, inputs};
    } catch (error) { return {error:error.message}; }
  }, [sourceSheets, edits, mapping, distributions]);
  if (model.error) return <p role="alert">{model.error}</p>;
  const scoreByKey = new Map(model.inputs.map(({key},i)=>[key,scores?.[i]]));
  return <div className="simulation-economic-preview">
    <p className="note">Economic-impact preview · Based on the 10th–90th percentiles of each uncertain variable.</p>
    <Tornado curves={model.curves} current={model.reference}
      caption="Other inputs at their expected values" referenceLabel="Expected-input reference"
      direction="max" format={value=>economicDisplay(value, model.format)}
      exact={value=>String(value)} detail={curve=>{
        const score=scoreByKey.get(curve.variable.key);
        return '10th percentile input ' + curve.p10 + ' → ' + curve.lowInput +
          '; 90th percentile input ' + curve.p90 + ' → ' + curve.highInput +
          (Number.isFinite(score) ? '; Spearman ' + score.toFixed(2) : '');
      }}/>
  </div>;
}
