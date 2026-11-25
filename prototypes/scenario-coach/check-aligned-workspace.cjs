const assert=require('node:assert/strict');
const { chromium }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { mkdir, readFile }=require('node:fs/promises');
const { resolve }=require('node:path');
const screen=process.env.SCENARIO_EXPORT_TEST_DIR;

async function verifyAlignment(page, width) {
  const layout = await page.locator('.workspace-group').evaluateAll((groups) => groups.map((group) => {
    const rect = (node) => {
      const { top, bottom, left, right } = node.getBoundingClientRect();
      return { top, bottom, left, right };
    };
    return [rect(group.querySelector('.workspace-controls')), rect(group.querySelector('.workspace-output'))];
  }));
  assert.equal(layout.length, 4);
  for (let i=0;i<layout.length;i++) {
    const [left,right]=layout[i];
    if (width>810) {
      assert.ok(Math.abs(left.top-right.top)<1, JSON.stringify(layout));
      assert.ok(left.right<right.left);
    } else {
      assert.ok(left.bottom<=right.top);
      assert.ok(Math.abs(left.left-right.left)<1);
    }
    if (i) assert.ok(left.top>=Math.max(...layout[i-1].map(({bottom})=>bottom)));
  }
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width + 1) return [];
    return [width, document.documentElement.scrollWidth, ...[...document.querySelectorAll('main, main *')]
      .filter((node) => node.getBoundingClientRect().right > width + 1 &&
        !node.closest('.sheet-scroll, .table-wrap')).slice(0, 20)
      .map((node) => [node.tagName, String(node.className), node.getBoundingClientRect().right])];
  });
  assert.deepEqual(overflow, []);
}

async function verifyEndpoints(chart) {
  const mismatches=await chart.locator('.tornado-row').evaluateAll((rows)=>{
    const current=Number(rows[0].closest('.tornado').dataset.baseline);
    const lo=Math.min(current,...rows.map(row=>Number(row.dataset.min)));
    const hi=Math.max(current,...rows.map(row=>Number(row.dataset.max)));
    return rows.flatMap(row=>{
      const {x,width,y,bottom}=row.querySelector('.tornado-track').getBoundingClientRect();
      const plot=row.getBoundingClientRect();
      const guides=[...row.querySelectorAll('.tornado-leader line')];
      return ['low','high'].flatMap((side,index)=>{
        const node=row.querySelector('.tornado-'+side);
        if(!node) return Number(row.dataset.min)===Number(row.dataset.max)&&index===1?[]:['missing label'];
        const value=Number(row.dataset[index===0?'min':'max']);
        const relative=(hi===lo ? .5 : (value-lo)/(hi-lo))*width;
        const rect=node.getBoundingClientRect();
        const dx=Math.abs(rect.x+rect.width/2-(x+relative));
        const guide=guides.find(line=>Number(line.getAttribute('y1'))===(index===0?18:24));
        const guideAligned=guide&&Math.abs(Number(guide.getAttribute('x1'))-relative)<2;
        const correctHeight=index===0?rect.bottom<=y:rect.top>=bottom;
        return correctHeight&&rect.x>=plot.x-1&&rect.right<=plot.right+1&&node.title&&
          (dx<2||guideAligned)?[]:[{side,value,dx,correctHeight,guideAligned}];
      });
    });
  });
  assert.deepEqual(mismatches,[]);
  assert.equal(await chart.locator('.tornado-leader').count(),0);
}

async function check() {
  await mkdir(screen,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
  try {
    for (const [tag,file,widths] of [
      ['original',process.env.SCENARIO_REFERENCE_WORKBOOK,[1440,1920,1024,390]],
      ['revised',process.env.SCENARIO_SECOND_WORKBOOK,[1440,1920,1024,390]],
    ]) {
      const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}});
      await page.goto(process.env.SCENARIO_URL,{waitUntil:'domcontentloaded',timeout:45000});
      await page.locator('input[accept=".xlsx"]').setInputFiles(file);
      const button=(name)=>page.getByRole('button',{name,exact:true});
      const views=page.getByRole('group',{name:'Workbook views'});
      const view=(name)=>views.getByRole('button',{name,exact:true});
      const expand=async(name,open)=>{const control=view(name);if ((await control.getAttribute('aria-pressed'))!==String(open)) await control.click();};
      const save=(suffix)=>page.screenshot({path:resolve(screen,tag+'-'+suffix+'.png'),fullPage:true});
      await page.getByRole('radio',{name:'Make Profit change primary'}).check();
      await button('Confirm Configuration').click();
      await verifyAlignment(page,1440);
      const header=(name)=>page.getByRole('heading',{name,exact:true}).getByRole('button');
      await header('Sensitivity Analysis').click();
      assert.equal(await header('Scenario Results').getAttribute('aria-expanded'),'true');
      await header('Sensitivity Analysis').click();
      await header('Scenario Results').click();
      assert.equal(await header('Sensitivity Analysis').getAttribute('aria-expanded'),'true');
      await header('Scenario Results').click();
      const tornado=page.locator('.tornado');
      await verifyEndpoints(tornado);
      await tornado.screenshot({path:resolve(screen,tag+'-after-tornado.png')});
      await save('after-workspace');
      await expand('Scenario Results',false);
      await verifyAlignment(page,1440);
      assert.equal(await page.locator('.workspace-group .panel-toggle:visible').count(),9);
      await save('collapsed');
      for(const [name,slug] of [['Economic Model','model'],['Scenario Results','results'],['De-risking Analysis','decision'],['Decision Advisor','advisor']]){
        await expand(name,true);
        await verifyAlignment(page,1440);
        if (slug === 'model') {
          const whitespace = await page.locator('#economic-model-content').evaluate((content) =>
            content.getBoundingClientRect().bottom - content.querySelector('.sheet-scroll').getBoundingClientRect().bottom);
          assert.ok(whitespace < 32, 'Worksheet viewer fills the available model panel');
        }
        await save(slug);
        await expand(name,false);
      }
      for(const name of ['Economic Model','Scenario Results','De-risking Analysis','Decision Advisor']) await expand(name,true);
      await page.route('**/api/scenario/management-perspective',route=>route.fulfill({json:{narrative:
        ('Review verified demand and capacity before changing the commitment. Check which future decisions remain adjustable. '+
        'Consider the operational lead time and customer commitments before increasing capacity.\n\n').repeat(9)}}));
      await button('Generate AI Advice').click();
      await page.locator('.perspective-narrative').waitFor();
      const panels=await page.locator('[data-group=advisor]').evaluate(group=>[...group.querySelectorAll('section')].map(node=>node.offsetHeight));
      assert.ok(panels[1]>panels[0]);
      await save('long-mock-advice');
      for(const width of widths) {
        await page.setViewportSize({width,height:900});
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        await verifyAlignment(page,width);
        await verifyEndpoints(tornado);
        await save('all-expanded-'+width);
      }
      await page.setViewportSize({width:1440,height:900});
      const divider=page.getByRole('separator',{name:'Resize workspace panels',exact:true});
      for(const [key,slug,step] of [['ArrowLeft','resized-left',5],['ArrowRight','resized-right',10]]) {
        for(let i=0;i<step;i++) await divider.press(key);
        await verifyAlignment(page,1440);
        await verifyEndpoints(tornado);
        await save(slug);
        await page.setViewportSize({width:1024,height:900});
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        await verifyAlignment(page,1024);
        await verifyEndpoints(tornado);
        await page.setViewportSize({width:1440,height:900});

      }
      if(tag==='original') {
        const [download]=await Promise.all([page.waitForEvent('download'),button('Save Project (.json)').click()]);
        const project=JSON.parse(await readFile(await download.path(),'utf8'));
        const {sheet}=project.workspace.mapping.inputs[0].input;
        project.workspace.mapping.inputs.push({input:{sheet,cell:'D43'},label:{sheet,cell:'D42'}});
        await page.locator('input[accept=".json"]').setInputFiles({name:'two-decisions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
        await page.getByText('Project opened').waitFor();
        await expand('De-risking Analysis',true);
        assert.equal(await page.locator('.decision-dial svg[role=slider]').count(),2);
        await save('multiple-dials');
      }
      console.log(tag+' workspace and endpoints passed at '+widths.join(', '));
      await page.close();
    }
    const page=await browser.newPage({viewport:{width:390,height:900}});
    await page.goto(process.env.SCENARIO_URL,{waitUntil:'domcontentloaded',timeout:45000});
    await page.evaluate(async()=>{
      const { createElement }=(await import('/node_modules/.vite/deps/react.js')).default;
      const { createRoot }=(await import('/node_modules/.vite/deps/react-dom_client.js')).default;
      const { Tornado }=await import('/SensitivityPanel.jsx');
      const css=document.createElement('section');
      css.style.margin='1rem';
      document.querySelector('main').prepend(css);
      const range=[[-120,140],[-1,1],[-30,-30],[0,38],[5,5.1],[12,19]];
      const curves=range.map(([min,max],i)=>({variable:{key:String(i),title:['Across zero','Near baseline','Coincident','One at baseline','Rounded alike','Same side'][i]},min,max,spread:max-min}));
      createRoot(css).render(createElement(Tornado,{curves,current:0,active:'0',choose(){},
        direction:'min',format:(value)=>String(Math.round(value)),exact:(value)=>String(value)}));
    });
    const chart=page.locator('.tornado');
    await chart.locator('.tornado-low').first().waitFor({state:'attached'});
    await verifyEndpoints(chart);
    const short=chart.getByRole('button',{name:/Rounded alike/});
    assert.equal(await short.locator('.tornado-low').textContent(),await short.locator('.tornado-high').textContent());
    assert.notEqual(await short.locator('.tornado-low').getAttribute('title'),await short.locator('.tornado-high').getAttribute('title'));
    await chart.screenshot({path:resolve(screen,'tornado-edge-cases.png')});
    console.log('Tornado edge, cost minimization, coincident and rounded labels passed');
  } finally { await browser.close(); }
}
check().catch(error=>{console.error(error);process.exitCode=1;});
