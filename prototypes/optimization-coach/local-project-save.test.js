import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeLocalProject } from './local-project-save.js';

test('native Save overwrites the existing project and Save As returns a new identity', async () => {
  const writes = [];
  const handle = name => ({ name, async createWritable() {
    return { async write(blob) { writes.push([name, await blob.text()]); }, async close() {} };
  } });
  const first = handle('A.json');
  const second = handle('B.json');
  const picker = async () => second;
  const saved = await writeLocalProject({ text:'A content', name:first.name, handle:first, picker:()=>assert.fail() });
  assert.equal(saved.handle, first);
  const copied = await writeLocalProject({ text:'B content', name:first.name, handle:first, saveAs:true, picker });
  assert.equal(copied.handle, second);
  assert.deepEqual(writes, [['A.json','A content'],['B.json','B content']]);
});

test('canceled, failed and download-only operations cannot report a native save', async () => {
  const canceled = await writeLocalProject({ text:'draft', name:'A.json', picker:async()=>{
    throw new DOMException('Canceled','AbortError');
  } });
  assert.equal(canceled, null);
  let aborted = false;
  const handle = { name:'A.json', async createWritable() {
    return { async write() {}, async close() { throw Error('disk write failed'); }, async abort() { aborted = true; } };
  } };
  await assert.rejects(writeLocalProject({ text:'draft', name:'A.json', handle }), /disk write failed/);
  assert.equal(aborted, true);
  const fallback = await writeLocalProject({ text:'draft', name:'A.json', download(blob,name) {
    assert.equal(blob.type, 'application/json');
    assert.equal(name, 'A.json');
  } });
  assert.equal(fallback.downloaded, true);
  assert.equal(fallback.handle, null);
});
