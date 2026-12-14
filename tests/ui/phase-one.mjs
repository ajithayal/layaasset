import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:8081';
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = randomUUID(), email = 'phase-'+id+'@example.test', password = randomUUID();
execFileSync('docker',['compose','exec','-T','-e','BOOTSTRAP_EMAIL','-e','BOOTSTRAP_ORG','-e','BOOTSTRAP_PASSWORD','api','node','apps/api/dist/main.js','--create-admin'],{
  env:{...process.env,BOOTSTRAP_EMAIL:email,BOOTSTRAP_ORG:id,BOOTSTRAP_PASSWORD:password}
});
const browser=await chromium.launch({channel:process.env.UI_BROWSER_CHANNEL || 'msedge'});
const page=await browser.newPage({baseURL:origin,viewport:{width:1440,height:900}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error' && !(m.location().url.endsWith('/auth/me') && m.text().includes('401')))errors.push(m.text());});
try {
  await page.goto('/dashboard');
  await page.getByLabel('Username or email').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button',{name:'Sign in'}).click();
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  await nav.waitFor();
  const keys='dashboard asset-management qr-barcode employees allocation inventory network cloud software-licenses procurement invoices vendors warranty-amc maintenance service-desk approvals audit finance disposal organization documents notifications integrations reports security admin'.split(' ');
  assert.deepEqual(await nav.locator('a.group-toggle').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),keys.map(k=>'/'+k));
  await page.getByRole('group', { name: 'Group assets by' }).getByRole('button', { name: /^site$/i }).click();
  await page.getByRole('heading', { name: 'Assets by site' }).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: 'Find an asset' }).waitFor();
  await page.keyboard.press('Escape');
  await nav.getByRole('button',{name:'Toggle Asset Management',exact:true}).click();
  await nav.getByRole('link',{name:'Laptop Issue',exact:true}).click();
  await page.waitForURL('**/assets/laptop-issue');
  await page.locator('main h1').waitFor();
  for(const key of keys){
    await nav.locator('a[href="/'+key+'"]').click();
    await page.waitForURL('**/'+key);
    await page.locator('main h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    assert.equal(await nav.locator('a[aria-current=page]').getAttribute('href'),'/'+key);
    assert.equal(await page.getByRole('alert').filter({hasText:/permission|failed|error|unable/i}).count(),0,key);
  }
  await nav.locator('a[href="/procurement"]').focus(); await page.keyboard.press('Enter'); await page.waitForURL('**/procurement');
  await page.goBack(); await page.waitForURL('**/admin'); await page.goForward(); await page.waitForURL('**/procurement');
  const post=async(path,json)=>{const response=await page.request.post('/api/v1/'+path,{data:json,headers:{Origin:origin}});assert.ok(response.ok(),await response.text());return response.json();};
  const employee='staff-'+id+'@example.test';
  execFileSync('docker',['compose','exec','-T','-e','BOOTSTRAP_EMAIL','-e','BOOTSTRAP_ORG','-e','BOOTSTRAP_PASSWORD','-e','BOOTSTRAP_ROLE','api','node','apps/api/dist/main.js','--create-user'],{
    env:{...process.env,BOOTSTRAP_EMAIL:employee,BOOTSTRAP_ORG:id,BOOTSTRAP_PASSWORD:password,BOOTSTRAP_ROLE:'employee'}
  });
  await post('employees',{employeeId:'EMP-1',name:'Test employee',email:employee,manager:email,company:'QA Company',site:'North'});
  const staff=await browser.newContext({baseURL:origin});
  try {
    const submit=(path,data)=>staff.request.post('/api/v1/'+path,{data,headers:{Origin:origin}});
    assert.ok((await submit('auth/login',{email:employee,password})).ok());
    assert.equal((await staff.request.get('/api/v1/reports/snapshot')).status(),403);
    assert.ok((await submit('equipment/requests',{kind:'issue',reason:'Phase one acceptance'})).ok());
    const restricted=await staff.newPage(); await restricted.goto('/admin');
    await restricted.getByText('You do not have permission to open this page.').waitFor();
    assert.equal(await restricted.getByRole('link',{name:'System Administration'}).count(),0);
    await restricted.getByRole('button', { name: 'Toggle Approval & Workflow Management' }).click();
    await restricted.getByRole('link', { name: 'Laptop Issue', exact: true }).waitFor();
    assert.equal(await restricted.getByRole('link', { name: 'All Assets' }).count(), 0);
  } finally {await staff.close();}
  await nav.locator('a[href="/approvals"]').click();
  const queue=page.locator('.phase-board section').filter({has:page.getByRole('heading',{name:'Pending IT',exact:true})});
  await page.locator('.phase-board article').filter({hasText:employee}).dragTo(queue);
  await page.locator('input[name=note]').fill('Manager approved in browser');
  await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await queue.getByText(employee+' · issue',{exact:true}).waitFor();
  for(const site of ['North','South'])await post('assets',{name:'Monitor '+site,category:'Monitor',company:'QA Company',site});
  await page.goto('/asset-management');await page.getByRole('combobox',{name:/^Company/}).selectOption('QA Company');
  await page.getByRole('combobox',{name:/^Site/}).selectOption('North');
  await page.getByText('Monitor North',{exact:true}).first().waitFor();
  await page.getByText('Monitor South',{exact:true}).waitFor({state:'hidden'});
  await page.getByLabel('Search all assets').click();await page.getByRole('dialog').getByRole('textbox').fill('Test employee');
  await page.getByRole('link').filter({hasText:employee}).click();await page.waitForURL('**/employees?q=*');
  await page.getByRole('gridcell',{name:employee,exact:true}).waitFor();
  await nav.locator('a[href="/reports"]').click();
  await page.getByLabel('Asset CSV').setInputFiles({name:'inventory.csv',mimeType:'text/csv',buffer:Buffer.from('tag,name,type,user,status\nPHASE-1,"Dock, USB",Accessory,,Available')});
  await page.getByText('1 assets imported.').waitFor();
  for(const name of ['Assets CSV','Licenses CSV','Inventory snapshot JSON']){
    const ready=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();assert.ok((await ready).suggestedFilename());
  }
  await nav.locator('a[href="/allocation"]').click();
  await page.getByLabel('Move PHASE-1 · Dock, USB',{exact:true}).selectOption(email);
  await page.locator('input[name=note]').fill('Phase one acceptance');
  await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await page.locator('section').filter({has:page.getByRole('heading',{name:email,exact:true})}).getByText('PHASE-1 · Dock, USB').waitFor();
  await post('modules/maintenance-work-orders',{action:'create',values:{reference:'WO-PHASE',assetTag:'PHASE-1',type:'Corrective',status:'Open'}});
  await nav.locator('a[href="/maintenance"]').click();
  await page.getByLabel('Move WO-PHASE · PHASE-1').selectOption('In progress');
  await page.locator('input[name=note]').fill('Acceptance test');
  await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await page.locator('.phase-board section').filter({has:page.getByRole('heading',{name:'In progress',exact:true})}).getByText('WO-PHASE · PHASE-1').waitFor();
  await post('modules/software-license-inventory',{action:'create',values:{reference:'LICENSE-PHASE',product:'Test entitlement',seats:'10',used:'3'}});
  await nav.locator('a[href="/dashboard"]').click();
  await page.getByRole('progressbar',{name:'Test entitlement seat usage'}).waitFor();
  await page.getByLabel('Collapse sidebar').click(); await page.reload(); await page.getByLabel('Expand sidebar').waitFor();
  await page.getByLabel('Choose theme').click();await page.getByRole('menuitem',{name:'Dark',exact:true}).click();await page.reload();await page.locator('.workspace[data-theme=dark]').waitFor();
  await page.setViewportSize({width:390,height:844});await page.getByLabel('Open navigation').click();
  await page.getByRole('link',{name:'Procurement Management',exact:true}).click();
  await page.getByText('Module planned for next phase',{exact:true}).waitFor();
  assert.equal(await page.locator('main button').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('Passed all 26 menu routes, scoped inventory, CSV import, three exports, allocation, saved rail and theme, mobile drawer and planned state.');
} catch (error) { console.error(page.url(), errors, (await page.locator('body').ariaSnapshot()).slice(-2800)); throw error; } finally { await browser.close(); }
