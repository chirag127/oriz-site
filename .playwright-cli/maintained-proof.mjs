import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startCaptureProxy} from '../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site',dest=root+'/.playwright-cli/maintained-proof';await mkdir(dest,{recursive:true});
const req=createRequire(root+'/site/package.json'),{chromium}=req('playwright'),AxeBuilder=req('@axe-core/playwright').default;
const proxy=await startCaptureProxy(),results=[];let browser;
try { browser=await chromium.launch({proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const name of ['images','design','dev-tools']) {
 const site=root+'/subs/oriz-apps/subs/oriz-apps-oriz-'+name+'/site',out=site+'/out';
 const identity={buildId:(await readFile(site+'/.next/BUILD_ID','utf8')).trim(),indexMtime:(await stat(out+'/index.html')).mtime.toISOString(),kind:'selected homepage export, not deployable complete build'};
 const server=createServer(async(q,s)=>{try{let p=new URL(q.url,'http://localhost').pathname;if(!p.startsWith('/'+name+'/')){s.writeHead(404).end();return;}p=decodeURIComponent(p.slice(name.length+2));if(!p||p.endsWith('/'))p+='index.html';const f=path.resolve(out,p);if(!f.startsWith(path.resolve(out)+path.sep)){s.writeHead(403).end();return;}s.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm'})[path.extname(f)]||'application/octet-stream');s.end(await readFile(f));}catch{s.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try {for(const width of [1280,390])for(const colorScheme of ['light','dark']) {
 const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block'}),row={name,width,colorScheme,identity,blocked:[],errors:[]};results.push(row);
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(row.blocked.push(r.request().url()),r.abort()));
 const page=await ctx.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>row.errors.push(e.message));
 try {
 row.status=(await page.goto(origin+'/'+name+'/',{waitUntil:'networkidle'})).status();assert.equal(row.status,200);
 row.headings=await page.locator('h1,h2,h3').allTextContents();assert.ok(row.headings.length);
 row.surface=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,theme:document.documentElement.className,tokens:Object.fromEntries(['--background','--foreground','--primary','--ring','--muted-foreground'].map(k=>[k,getComputedStyle(document.body).getPropertyValue(k)]))}));assert.ok(row.surface.scroll<=width);assert.equal(row.surface.theme.includes('dark'),colorScheme==='dark');assert.ok(Object.values(row.surface.tokens).every(Boolean));
 row.axe=(await new AxeBuilder({page}).analyze()).violations;assert.equal(row.axe.length,0);
 if(width===390){const menu=page.locator('summary[aria-label="Open menu"]');await menu.focus();await page.keyboard.press('Enter');assert.equal(await menu.evaluate(e=>e.parentElement.open),true);await page.keyboard.press('Tab');row.menuLink=await page.evaluate(()=>({tag:document.activeElement.tagName,href:document.activeElement.getAttribute('href')}));assert.equal(row.menuLink.tag,'A');assert.ok(row.menuLink.href.startsWith('/'+name+'/'));await page.keyboard.press('Escape');await page.waitForTimeout(350);row.menuReturned=await menu.evaluate(e=>e===document.activeElement&&!e.parentElement.open);assert.equal(row.menuReturned,true);}
 const search=page.locator('[data-oriz-palette-open]');
 if(name==='dev-tools'){await search.focus();await page.keyboard.press('Enter');await page.getByRole('dialog').waitFor();assert.equal(await page.getByRole('combobox').evaluate(e=>e===document.activeElement),true);await page.getByRole('combobox').fill('JWT');await page.getByRole('option').filter({hasText:'JWT'}).first().waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});await page.waitForTimeout(350);row.searchReturned=await search.evaluate(e=>e===document.activeElement);assert.equal(row.searchReturned,true);}else{assert.equal(await search.count(),0);await page.keyboard.press('Control+k');assert.equal(await page.getByRole('dialog').count(),0);row.searchDisabled=true;}
 await page.screenshot({path:dest+'/'+name+'-'+width+'-'+colorScheme+'.png',fullPage:true});assert.equal(row.errors.length,0);
 }catch(e){row.failure=e.message;}finally{await ctx.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}console.log(name,width,colorScheme,row.failure||'PASS');
 }}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
}finally{if(browser)await browser.close();await proxy.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}console.log('CLEANED');if(results.some(r=>r.failure))process.exitCode=1;
