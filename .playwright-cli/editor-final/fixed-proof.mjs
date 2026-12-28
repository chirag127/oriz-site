import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startCaptureProxy} from '../../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site',out=root+'/.playwright-cli/editor-final';
const require=createRequire(root+'/site/package.json');
const {chromium}=require('playwright');const {default:AxeBuilder}=require('@axe-core/playwright');
const names=['oriz-tools-text-md','oriz-tools-generators-qr'];
const proxy=await startCaptureProxy();let browser;const results=[];let server;
try{
browser=await chromium.launch({channel:'msedge',proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const name of names){
const dist=root+'/subs/oriz-tools/subs/'+name+'/site/dist';
server=createServer(async(req,res)=>{try{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const file=path.resolve(dist,'.'+p);if(!file.startsWith(path.resolve(dist)+path.sep))return res.writeHead(403).end();const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
for(const width of [1280,390])for(const colorScheme of ['light','dark']){
const owner=name+'/'+(width===390?'mobile':'desktop')+'-'+colorScheme;
const control=async action=>{const r=await fetch(proxy.url+'/control/'+owner,{method:'POST',headers:{authorization:'Bearer '+proxy.token,'x-capture-action':action}});if(!r.ok)throw Error('proxy control '+r.status);return r.json();};
await control('begin');const context=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block'});const blocked=[];await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():(blocked.push({type:route.request().resourceType()}),route.abort()));
const page=await context.newPage();page.setDefaultTimeout(2500);const errors=[];page.on('pageerror',e=>errors.push(e.message));const row={name,width,colorScheme,blocked,errors};
try{
row.status=(await page.goto(origin+'/',{waitUntil:'networkidle'})).status();
row.headings=await page.locator('h1').allTextContents();row.mainCount=await page.locator('main').count();row.layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.className,background:getComputedStyle(document.body).backgroundColor}));
row.defaults=await page.locator('main').innerText();row.inputs=await page.locator('main textarea,main input').evaluateAll(es=>es.map(e=>({label:e.getAttribute('aria-label'),placeholder:e.getAttribute('placeholder'),value:e.value})));
row.axe=(await new AxeBuilder({page}).analyze()).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
if(name.endsWith('text-md')) {
  row.previewHeading=await page.getByRole('article',{name:'Markdown document preview'}).locator('h1').count();
  await page.getByRole('button',{name:'focus',exact:true}).click();
  await page.mouse.move(0,0);
  await page.getByRole('button',{name:'focus',exact:true}).evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished));});
  row.focusAxe=(await new AxeBuilder({page}).analyze()).violations;
  await page.getByRole('button',{name:'focus',exact:true}).click();
  if(width===390)await page.getByRole('button',{name:'preview',exact:true}).click();
  row.taskNames=await page.getByRole('checkbox').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')));
  await page.mouse.move(0,0);
  await page.locator('.md-toolbar').evaluate(async e=>{await Promise.all(e.getAnimations({subtree:true}).map(a=>a.finished));});
  row.previewAxe=(await new AxeBuilder({page}).analyze()).violations;
} else {
  const typeTabs=page.getByRole('tablist',{name:'QR type',exact:true});
  await typeTabs.getByRole('tab',{name:'URL',exact:true}).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('[aria-label="QR type"] [aria-selected="true"]')?.textContent==='Wi-Fi');
  row.typeKeyboard=await typeTabs.getByRole('tab',{selected:true}).textContent();
  row.selectedTargets=await page.getByRole('tab',{selected:true}).evaluateAll(es=>es.map(e=>({name:e.textContent,target:!!document.getElementById(e.getAttribute('aria-controls'))})));
  const faq=page.locator('#faq').getByRole('button').first();await faq.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#faq button')?.getAttribute('aria-expanded')==='true');
  row.faqOpened=await faq.getAttribute('aria-expanded');await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#faq button')?.getAttribute('aria-expanded')==='false');
  row.faqClosed=await faq.getAttribute('aria-expanded');
  row.interactionAxe=(await new AxeBuilder({page}).analyze()).violations;
}
await page.screenshot({path:out+'/'+name+'-fixed-'+width+'-'+colorScheme+'.png',fullPage:true});
row.tabs=[];for(let i=0;i<8;i++){await page.keyboard.press('Tab');row.tabs.push(await page.evaluate(()=>({tag:document.activeElement.tagName,label:document.activeElement.getAttribute('aria-label')||document.activeElement.textContent?.trim().slice(0,80)})));}
const menu=width===390?page.locator('summary[aria-label="Open menu"]'):page.locator('summary').filter({hasText:'More tools'}).first();row.menu={count:await menu.count()};if(await menu.count()){await menu.focus();await page.keyboard.press('Enter');row.menu.open=await menu.evaluate(e=>e.parentElement.open);await page.keyboard.press('Tab');row.menu.focus=await page.evaluate(()=>document.activeElement.textContent?.trim());await menu.focus();await page.keyboard.press('Enter');row.menu.closed=await menu.evaluate(e=>!e.parentElement.open);}
const search=page.getByRole('button',{name:/Search/}).first();row.search={count:await search.count()};if(await search.count()){await search.focus();await page.keyboard.press('Enter');const dialog=page.getByRole('dialog');await dialog.waitFor({state:'visible'});row.search.focus=await page.evaluate(()=>({tag:document.activeElement.tagName,placeholder:document.activeElement.getAttribute('placeholder')}));await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});row.search.closed=true;row.search.restored=await search.evaluate(e=>e===document.activeElement);}
}catch(e){row.failure=String(e);}finally{await context.close();row.proxyDenials=await control('finish');results.push(row);await writeFile(out+'/fixed-ui-results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));console.log(name,width,colorScheme,row.failure||'captured');}
}
server.closeAllConnections();await new Promise(r=>server.close(r));server=null;
}
}finally{if(browser)await browser.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await proxy.close();await writeFile(out+'/fixed-ui-results.json',JSON.stringify({results,proxyDenials:proxy.denials,cleanup:true},null,2));}
