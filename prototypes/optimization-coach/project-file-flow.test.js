import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { holdoutWorkbook } from './holdout-fixture.js';
import { openProject, serializeProject } from './project.js';

test('project controls protect pending worksheet edits and save only confirmed changes', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url:'http://localhost/',pretendToBeVisual:true });
  const { window } = dom;
  Object.assign(globalThis,{window,Element:window.Element,document:window.document,DOMParser:window.DOMParser,
    requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame});
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const server = await createServer({ configFile:false,css:{postcss:{plugins:[]}},optimizeDeps:{noDiscovery:true},
    server:{middlewareMode:true,ws:false} });
  const { act } = await import('react');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const bytes = holdoutWorkbook();
  const original = serializeProject({ name:'Synthetic A.xlsx',bytes },{objective:[],variables:[],constraints:[]},[],'',{});
  let disk = original;
  let writes = 0;
  let failWrite = false;
  const handle = {
    name:'A.json',
    getFile:async()=>({ name:'A.json',size:disk.length,text:async()=>disk }),
    createWritable:async()=>({ async write(blob) { if (failWrite) throw Error('Failed write'); disk=await blob.text(); writes++; },
      async close() {},async abort() {} }),
  };
  window.showOpenFilePicker = async () => [handle];
  const button = name => [...window.document.querySelectorAll('button')].find(item=>
    item.getAttribute('aria-label')===name || item.textContent.trim()===name);
  const click = async name => act(async()=>{ assert.ok(button(name),name); button(name).click(); });
  const status = () => window.document.querySelector('[aria-label="Project status"]').textContent;
  const beforeUnload = () => {
    const event = new window.Event('beforeunload',{cancelable:true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    await act(async()=>{ await server.ssrLoadModule('/app.jsx'); });
    await click('Open Project');
    assert.match(status(),/A.json . Saved/);
    assert.equal(beforeUnload(),false);
    await act(async()=>window.document.querySelector('[data-cell="P18"]').dispatchEvent(
      new window.MouseEvent('click',{bubbles:true,detail:1})));
    await act(async()=>window.document.querySelector('[data-cell="P18"]').dispatchEvent(
      new window.MouseEvent('dblclick',{bubbles:true})));
    assert.match(status(),/Pending edits/);
    await click('Save Project');
    await click('New');
    assert.match(status(),/Pending edits/);
    assert.equal(writes,0);
    assert.equal(beforeUnload(),true);
    const input = window.document.querySelector('[data-cell="P18"] input');
    assert.ok(input);
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    await act(async()=>{
      setValue.call(input,'25');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    await click('Apply model edit');
    assert.match(status(),/Pending edits/);
    await click('Open Project');
    assert.match(status(),/Pending edits/);
    await click('Confirm all corrections');
    assert.match(status(),/Unsaved changes/);
    await click('New');
    assert.ok(window.document.querySelector('dialog[open]'));
    await click('Cancel');
    failWrite=true;
    await click('Save Project');
    assert.match(status(),/A.json . Unsaved changes/);
    assert.equal(writes,0);
    failWrite=false;
    await click('Save Project');
    assert.equal(writes,1);
    assert.match(status(),/A.json . Saved/);
    assert.deepEqual(openProject(disk).confirmed,[{sheet:'Weekend plan',cell:'P18',value:25}]);
    await click('Open Project');
    assert.match(status(),/A.json . Saved/);
    assert.equal(beforeUnload(),false);
  } finally {
    await server.close();
    dom.window.close();
  }
});
