import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startCaptureProxy} from '../../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site',out=root+'/.playwright-cli/files-final',dist=root+'/subs/oriz-tools/subs/oriz-tools-files-pdf/site/dist',base='/tools/files/pdf/';
const require=createRequire(root+'/site/package.json'),{chromium}=require('playwright');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(!p.startsWith(base))throw Error();let rel=decodeURIComponent(p.slice(base.length));if(!rel||rel.endsWith('/'))rel+='index.html';const f=path.resolve(dist,rel);if(!f.startsWith(path.resolve(dist)+path.sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');res.end(await readFile(f));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,proxy=await startCaptureProxy();let browser;const rows=[];
try{
browser=await chromium.launch({channel:'msedge',proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const width of [1280,390])for(const colorScheme of ['light','dark']){
const c=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block'}),row={width,colorScheme,errors:[],blocked:[]};c.setDefaultTimeout(4000);
await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(row.blocked.push(r.request().resourceType()),r.abort()));const p=await c.newPage();p.on('pageerror',e=>row.errors.push(e.message));
try{
await p.goto(origin+base,{waitUntil:'networkidle'});const opener=p.getByRole('button',{name:/Search/});await opener.focus();await p.keyboard.press('Enter');const dialog=p.getByRole('dialog');await dialog.waitFor({state:'visible'});const input=dialog.locator('input').first();await input.fill('merge');const item=dialog.getByRole('option',{name:/merge/i}).first();await item.waitFor({state:'visible'});row.items=await dialog.getByRole('option').allTextContents();row.roles=await dialog.getByRole('option').evaluateAll(es=>es.map(e=>({role:e.getAttribute('role'),text:e.textContent})));
await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});row.escapeRestoresOpener=await opener.evaluate(e=>e===document.activeElement);row.focusAfterEscape=await p.evaluate(()=>({tag:document.activeElement.tagName,text:document.activeElement.textContent?.slice(0,120)}));
await opener.focus();await p.keyboard.press('Enter');await dialog.waitFor({state:'visible'});await input.fill('merge');await item.waitFor({state:'visible'});await item.focus();await p.keyboard.press('Enter');await p.waitForURL(origin+base+'merge/');row.destination=p.url();row.h1=await p.locator('h1').allTextContents();await p.screenshot({path:out+'/pdf-search-'+width+'-'+colorScheme+'.png'});
}catch(e){row.failure=String(e);row.dialogText=await p.locator('[role=dialog]').allTextContents();}
rows.push(row);await c.close();console.log(JSON.stringify(row));
}
}finally{if(browser)await browser.close();await proxy.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
await writeFile(out+'/pdf-search-results.json',JSON.stringify({rows,proxyDenials:proxy.denials,cleanup:'Owned contexts, browser, proxy and server closed'},null,2));
