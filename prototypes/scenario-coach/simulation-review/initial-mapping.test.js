import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSimulationMapping } from './initial-mapping.js';

const ref = cell => ({sheet:'Model', cell});
function model(inputs) {
  const pct = {format:'0%', value:0.05};
  return [{name:'Model', cells:{
    A8:{value:'Sales demand growth'}, B8:{...pct, ...inputs.B8}, E8:pct, C8:pct, D8:pct,
    A9:{value:'Unit price growth'}, B9:{...pct, ...inputs.B9}, E9:pct,
    A10:{value:'Material price growth'}, B10:{...pct, ...inputs.B10}, E10:pct,
    A11:{value:'Fixed cost price growth'}, B11:{...pct, ...inputs.B11}, E11:pct,
    A20:{value:'Profit'}, B20:{value:10, formula:'B8+B9+B10+B11+E8', format:'General'},
    A21:{value:'Net profit'}, B21:{value:10, formula:'B20+B10', format:'General'},
  }}];
}
test('orders numerical assumptions by label row and retains adjacent referenced inputs', () => {
  const found = initialSimulationMapping(model({})).variables;
  assert.deepEqual(found.map(({input}) => input), ['B8','B9','B10','B11'].map(ref));
});
test('leaves adjacent array and shared-formula cells unconfirmed even with cached values', () => {
  const found = initialSimulationMapping(model({
    B8:{formula:'_xll.PsiTriangular(C8,E8,D8)',formulaType:'array'},
    B9:{formula:'E9'}, B10:{formula:'',formulaType:'shared'}, B11:{formula:'E11'},
  })).variables;
  assert.deepEqual(found.map(({label,input,displayedInput}) => [label.cell,input,displayedInput]), [
    ['A8',null,ref('B8')], ['A9',null,ref('B9')], ['A10',null,ref('B10')], ['A11',null,ref('B11')],
  ]);
});

test('fresh Simulation mapping suggests only its primary economic output', () => {
  const mapping = initialSimulationMapping(model({}));
  assert.equal(mapping.objective.cells.length, 1);
  assert.deepEqual(mapping.secondary, []);
});
