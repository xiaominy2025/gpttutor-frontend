import assert from 'node:assert/strict';
import test from 'node:test';
import {writeLocalProject} from './local-project-save.js';

test('Save As rejects a distinct handle to the current file before opening a writer', async () => {
  const current = { name: 'current.json' };
  const alias = {
    async isSameEntry(handle) { return handle === current; },
    async createWritable() { assert.fail('The current file must not be opened for writing'); },
  };
  await assert.rejects(writeLocalProject({
    text: '{}', name: current.name, handle: current, saveAs: true, picker: async () => alias,
  }), /different file/);
});

test('first Save and Save As choose a file, and subsequent Save uses the same handle', async () => {
  let selected = [];
  const picker = async ({suggestedName}) => {
    const handle = {name:suggestedName, text:'',
      async createWritable() {
        let draft;
        return {async write(blob) { draft = await blob.text(); }, async close() { handle.text = draft; }};
      }};
    selected.push(handle);
    return handle;
  };
  const write = options => writeLocalProject({picker,name:'first.json',text:'first', ...options});
  const first = await write();
  await write({handle:first.handle,text:'updated'});
  assert.equal(selected.length,1);
  assert.equal(first.handle.text,'updated');
  const copy = await write({handle:first.handle,saveAs:true,name:'copy.json',text:'copy'});
  assert.equal(copy.name,'copy.json');
  assert.equal(copy.handle.text,'copy');
  assert.equal(first.handle.text,'updated');
});

test('cancellation, denied permission and write failure never report a successful save', async () => {
  const pickerError = name => async () => { throw new DOMException('test',name); };
  assert.equal(await writeLocalProject({text:'draft',picker:pickerError('AbortError')}),null);
  await assert.rejects(writeLocalProject({text:'draft',picker:pickerError('NotAllowedError')}),{name:'NotAllowedError'});
  let aborted = false;
  const handle = {async createWritable() {
    return {async write(){},async close(){throw Error('Commit failed');},async abort(){aborted=true;}};
  }};
  await assert.rejects(writeLocalProject({text:'draft',handle}),/Commit failed/);
  assert.ok(aborted);
});

test('without a picker the fallback passes the original format and reports a download', async () => {
  let received;
  const download = (blob,name) => {received = {blob,name};};
  assert.deepEqual(await writeLocalProject({text:'{"type":"project"}',name:'local.json',download}),
    {name:'local.json',handle:null,downloaded:true});
  assert.equal(received.blob.type,'application/json');
  assert.equal(await received.blob.text(),'{"type":"project"}');
});
