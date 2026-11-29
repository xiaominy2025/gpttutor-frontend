import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAdvice } from './advisor-preview.js';
test('Advisor guard accepts grounded three-part narrative and rejects unsupported quantities',()=>{
  const evidence={insights:['Verified optimum 260.']};
  const text='Objectives\nAllocate resources.\nAnalysis\nThe verified objective is 260.\nHuman Judgment\nCompare implementation costs first.';
  assert.equal(validateAdvice(text,evidence).length,3);
  assert.deepEqual(validateAdvice('## **Objectives**\nAllocate resources.\n\n**Analysis:**\nThe verified objective is **260**.\n\n### Human Judgment:\n*Compare implementation costs first.*',evidence),
    [['Objectives','Allocate resources.'],['Analysis','The verified objective is **260**.'],['Human Judgment','*Compare implementation costs first.*']]);
  assert.throws(()=>validateAdvice(text.replace('260','270'),{...evidence, managementObjective:'Target 270'}),/evidence check/);
  assert.throws(()=>validateAdvice('Analysis\nAn incomplete response.',evidence),/structure was invalid/);
});
