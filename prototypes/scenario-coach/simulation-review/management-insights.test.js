import assert from 'node:assert/strict';
import test from 'node:test';
import {managementInsights} from './management-insights.js';

const original = {value:3,mean:10,low:0,high:15};
const selected = {value:4,mean:12,low:-8,high:25};
const cached = {value:2,mean:100,low:80,high:150};
const evidence = {output:'Profit',decision:'Machine count',coverage:80,target:9,selected:0,alternatives:[original]};
const curves = [{variable:{title:'Demand'},min:0,max:12,spread:12},{variable:{title:'Price'},min:3,max:10,spread:7}];
const comparison = {original:3,selected:4,coverage:90,rows:[cached,original,selected]};
const describe = options => managementInsights({evidence,curves,comparisonSelection:comparison,
  format:value=>'$'+value,alternative:String,targetCustom:true,targetLikelihood:.75,...options}).findings.map(row=>row[0].text);

test('insights use economic endpoints and the actual original and selected chart rows', () => {
  const [performance, uncertainties, alternatives] = describe();
  assert.match(performance,/set to 3, expected Profit is \$10.*\$9 target is 75%.*central 80%/);
  assert.match(uncertainties,/Demand.*\$12.*Price.*\$7/);
  assert.match(alternatives,/from 3 to 4.*rises by \$2 to \$12.*90% coverage.*widens by \$18/);
  assert.doesNotMatch(alternatives,/\$100|from 2/);
});

test('auto targets and unavailable or unchanged comparisons have distinct descriptions', () => {
  assert.match(describe({targetCustom:false})[0],/expected Profit of \$9/);
  assert.doesNotMatch(describe({targetCustom:false})[0],/\$9 target/);
  assert.match(describe({comparisonSelection:{...comparison,selected:3}})[2],/remains at 3/);
  assert.match(describe({comparisonSelection:{...comparison,rows:[cached,original],pending:true}})[2],/still being evaluated/);
  assert.doesNotMatch(describe({comparisonSelection:{...comparison,rows:[cached,original]}})[2],/\$100/);
});
