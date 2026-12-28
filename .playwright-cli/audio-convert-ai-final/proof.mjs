import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startCaptureProxy} from '../../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site';
const req=createRequire(root+'/site/package.json');
const {chromium}=req('playwright'); const AxeBuilder=req('@axe-core/playwright').default;
const dest=root+'/.playwright-cli/audio-convert-ai-final';
const results=[];const proxy=await startCaptureProxy();let browser;let server;
try {
 browser=await chromium.launch({channel:'msedge',headless:true,proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
 for(const name of ['audio','convert','ai']) {
 const base='/tools/'+name+'/';const dist=root+'/subs/oriz-tools/subs/oriz-tools-'+name+'/site/'+(name==='convert'?'dist':'out');
 server=createServer(async(q,s)=>{try {let p=new URL(q.url,'http://localhost').pathname;if(!p.startsWith(base)){s.writeHead(404).end();return;}if(name!=='audio')p=p.slice(base.length);else p=p.slice(1);if(!p||p.endsWith('/'))p+='index.html';const f=path.resolve(dist,p);if(!f.startsWith(path.resolve(dist)+path.sep)){s.writeHead(403).end();return;}s.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'})[path.extname(f)]||'application/octet-stream');s.end(await readFile(f));}catch{s.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 for(const width of [1280,390])for(const colorScheme of ['light','dark']) {
 const context=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block',permissions:[]});const blocked=[];
 await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();blocked.push({type:r.request().resourceType(),url:r.request().url()});return r.abort();});
 const page=await context.newPage();page.setDefaultTimeout(4000);const errors=[];const failures=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failures.push({url:r.url(),status:r.status()});});
 const row={name,width,colorScheme,errors,failures,blocked};results.push(row);
 try {
 row.status=(await page.goto(origin+base,{waitUntil:'networkidle'})).status();
 row.h1=await page.locator('h1').allTextContents();row.layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,theme:document.documentElement.className,background:getComputedStyle(document.body).backgroundColor}));
 row.body=await page.locator('main').innerText();
 row.tabOrder=[];for(let i=0;i<8;i++){await page.keyboard.press('Tab');row.tabOrder.push(await page.evaluate(()=>({tag:document.activeElement.tagName,text:document.activeElement.getAttribute('aria-label')||document.activeElement.textContent?.trim().slice(0,80)})));}
 const menu=width===390?page.locator('summary[aria-label="Open menu"]'):page.locator('summary').filter({hasText:'More tools'}).first();
 row.menu={};if(await menu.count()){await menu.focus();await page.keyboard.press('Enter');row.menu.open=await menu.evaluate(e=>e.parentElement.open);await page.keyboard.press('Escape');row.menu.escapeClosed=await menu.evaluate(e=>!e.parentElement.open);row.menu.focus=await menu.evaluate(e=>document.activeElement===e);if(!row.menu.escapeClosed){await menu.focus();await page.keyboard.press('Enter');}}
 const search=page.getByRole('button',{name:/Search/}).first();await search.focus();await page.keyboard.press('Enter');const dialog=page.getByRole('dialog');await dialog.waitFor({state:'visible'});row.search={opened:true,focused:await dialog.locator('input').evaluate(e=>document.activeElement===e)};
 await dialog.locator('input').fill('orizzznomatch');await page.waitForTimeout(200);row.search.empty=await dialog.innerText();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});row.search.closed=true;row.search.focus=await search.evaluate(e=>document.activeElement===e);
 row.axe=(await new AxeBuilder({page}).analyze()).violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
 await page.screenshot({path:dest+'/'+name+'-'+width+'-'+colorScheme+'.png',fullPage:true});
 }catch(e){row.checkError=e.message;}finally{await context.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}
 }
 server.closeAllConnections();await new Promise(r=>server.close(r));server=null;
 }
}finally{if(browser)await browser.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await proxy.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials,cleanup:'owned browser, static servers and proxy closed'},null,2));}
console.log(JSON.stringify(results.map(r=>({name:r.name,width:r.width,scheme:r.colorScheme,status:r.status,h1:r.h1,layout:r.layout,menu:r.menu,search:r.search,axe:r.axe,errors:r.errors,failures:r.failures,blocked:r.blocked,checkError:r.checkError})),null,2));
