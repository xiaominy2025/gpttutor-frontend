const label = cell => typeof cell?.value === 'string' ? cell.value.trim() : '';
const compact = cell => (cell?.formula ?? '').toUpperCase().replace(/[\s$=]/g,'');
const address = /^[A-Z]+[1-9]\d*$/;

// Infer only relationships supported by both nearby business labels and actual formulas.
export function workbookInterpretation(sheets, model, objectiveRef, objectiveLabel) {
  const cells = sheets.find(sheet => sheet.name === objectiveRef.sheet)?.cells ?? {};
  const tagged = (ref, pattern) => {
    const row = Number(ref.match(/\d+$/)?.[0]);
    for (let r=row; r>Math.max(0,row-5); r--) {
      if (pattern.test(label(cells['A'+r]))) return true;
    }
    return false;
  };
  const objective = /^([A-Z]+\d+)-([A-Z]+\d+)$/.exec(compact(cells[objectiveRef.cell]));
  const verifiedProfit = objective && tagged(objectiveRef.cell,/\bprofit\b/i) &&
    tagged(objective[1],/^(?:(?:quarterly|total) )?revenue$/i) &&
    tagged(objective[2],/^(?:(?:quarterly|total) )?(?:total )?costs?$/i);
  const original = typeof objectiveLabel === 'string' ? objectiveLabel.trim() : '';
  const semantics = (!original || /^total$/i.test(original)) && verifiedProfit ? 'profit' : original;
  const variables = new Set(model.variables.filter(variable=>variable.sheet===objectiveRef.sheet).map(variable=>variable.cell));
  const linked = new Set();
  for (const [ref,cell] of Object.entries(cells)) {
    if (!address.test(ref) || !tagged(ref,/^ending inventory$/i)) continue;
    const flow = /^([A-Z]+\d+)\+([A-Z]+\d+)-([A-Z]+\d+)$/.exec(compact(cell));
    if (!flow) continue;
    const [,begin,production,demand]=flow;
    const previous=compact(cells[begin]);
    const period=ref.match(/^[A-Z]+/)[0];
    if (!variables.has(production) || production.match(/^[A-Z]+/)[0]!==period ||
        !tagged(production,/^(?:units? produced|production quantities)$/i) ||
        !tagged(begin,/^beginning inventory$/i) || !tagged(demand,/^(?:units? demanded|demand)$/i) ||
        !address.test(previous) || previous.match(/^[A-Z]+/)[0]===period ||
        !tagged(previous,/^ending inventory$/i) || !cells[previous]?.formula) continue;
    linked.add(ref+'+'+begin);
    linked.add(begin+'+'+ref);
  }
  const carryingCost=linked.size>0 && Object.entries(cells).some(([cost,cell])=>{
    const average=/^\(([A-Z]+\d+\+[A-Z]+\d+)\)\/2\*[A-Z]+\d+$/.exec(compact(cell));
    return average && linked.has(average[1]) && tagged(cost,/^(?:(?:quarterly|total) )?inventory (?:carrying )?costs?$/i);
  });
  return {objective:semantics, inventoryCarryover:linked.size>0, inventoryCarryingCost:carryingCost};
}
