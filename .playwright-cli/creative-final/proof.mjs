import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startCaptureProxy} from '../../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site',out=root+'/.playwright-cli/creative-final';
const require=createRequire(root+'/site/package.json');const {chromium}=require('playwright');const AxeBuilder=require('@axe-core/playwright').default;
const results=[];const proxy=await startCaptureProxy();let browser;
try{browser=await chromium.launch({channel:'msedge',proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const site of ['design-color','design-diagram','productivity-invoice','productivity-resume']){
const dist=root+'/subs/oriz-tools/subs/oriz-tools-'+site+'/site/dist';
const server=createServer(async(req,res)=>{try{let rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const file=path.resolve(dist,rel);if(!file.startsWith(path.resolve(dist)+path.sep)){res.writeHead(403).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
try{for(const width of [1280,390])for(const colorScheme of ['light','dark']){
const context=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block'});const row={site,width,colorScheme,blocked:[],errors:[],keyboard:[]};
await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(row.blocked.push({type:r.request().resourceType(),url:r.request().url()}),r.abort()));
const page=await context.newPage();page.on('pageerror',e=>row.errors.push(e.message));
try{row.status=(await page.goto(origin,{waitUntil:'networkidle'})).status();await page.locator('h1').first().waitFor();row.headings=await page.locator('h1').allTextContents();row.layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.className,background:getComputedStyle(document.body).backgroundColor}));row.axe=(await new AxeBuilder({page}).analyze()).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));row.screenshot=out+'/'+site+'-'+width+'-'+colorScheme+'.png';await page.screenshot({path:row.screenshot,fullPage:true});
for(let i=0;i<22;i++){await page.keyboard.press('Tab');const focus=await page.evaluate(()=>({tag:document.activeElement.tagName,name:document.activeElement.getAttribute('aria-label')||document.activeElement.textContent?.trim().slice(0,90),href:document.activeElement.getAttribute('href')}));row.keyboard.push(focus);if(/^(Open menu|Search)$/i.test(focus.name)&&['SUMMARY','BUTTON'].includes(focus.tag)){await page.keyboard.press('Enter');row.keyboard.push({opened:await page.locator('details[open]').count(),dialogs:await page.getByRole('dialog').count(),focus:await page.evaluate(()=>document.activeElement.outerHTML.slice(0,300))});await page.keyboard.press('Tab');row.keyboard.push({insideFocus:await page.evaluate(()=>document.activeElement.outerHTML.slice(0,300))});await page.keyboard.press('Escape');row.keyboard.push({afterEscape:await page.evaluate(()=>document.activeElement.outerHTML.slice(0,300)),openAfterEscape:await page.locator('details[open]').count()});}}
}catch(e){row.failure=String(e);}finally{await context.close();results.push(row);await writeFile(out+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}}
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}}
}finally{if(browser)await browser.close();await proxy.close();}
await writeFile(out+'/results.json',JSON.stringify({command:'node C:/ws/repos/own/public/oriz-site/.playwright-cli/creative-final/proof.mjs',results,proxyDenials:proxy.denials,cleanup:'Owned browser, contexts, static servers and deny-only proxy closed'},null,2));console.log(JSON.stringify(results.map(r=>({site:r.site,width:r.width,colorScheme:r.colorScheme,status:r.status,headings:r.headings,layout:r.layout,axe:r.axe,errors:r.errors,blocked:r.blocked,failure:r.failure})),null,2));
