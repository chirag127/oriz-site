import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {mkdir,writeFile} from 'node:fs/promises';
import {startCaptureProxy} from '../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site';
const dest=root+'/.playwright-cli/next-default-final';await mkdir(dest,{recursive:true});
const req=createRequire(root+'/site/package.json');const {chromium}=req('playwright');const AxeBuilder=req('@axe-core/playwright').default;
process.env.NEXT_TELEMETRY_DISABLED='1';
const proxy=await startCaptureProxy();let browser;const results=[];
try {browser=await chromium.launch({proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const name of ['design','dev-tools']){
 const dir=root+'/subs/oriz-apps/subs/oriz-apps-oriz-'+name+'/site';const r=createRequire(dir+'/package.json');const next=r('next');const cfg=(await import(pathToFileURL(dir+'/next.config.mjs').href)).default;
 process.chdir(dir);
 const app=next({dev:true,dir,webpack:true,conf:{...cfg,distDir:'.playwright-cli/final-next'}});let server;
 try{await app.prepare();server=createServer((q,s)=>app.getRequestHandler()(q,s));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 for(const width of [1280,390])for(const colorScheme of ['light','dark']){const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block'});const blocked=[];await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():(blocked.push(route.request().url()),route.abort()));const page=await ctx.newPage();page.setDefaultTimeout(4000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const row={name,width,colorScheme,blocked,errors};results.push(row);try{
 const res=await page.goto(origin+'/'+name+'/',{waitUntil:'networkidle',timeout:90000});row.status=res.status();row.headings=await page.locator('h1,h2,h3').allTextContents();row.surface=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.className,bodyBackground:getComputedStyle(document.body).backgroundColor,bodyColor:getComputedStyle(document.body).color,tokens:Object.fromEntries(['--background','--foreground','--primary','--muted-foreground','--ring','--sidebar'].map(k=>[k,getComputedStyle(document.body).getPropertyValue(k)]))}));row.buttons=await page.getByRole('button').evaluateAll(es=>es.map(e=>({name:e.getAttribute('aria-label')||e.textContent,expanded:e.getAttribute('aria-expanded')})));
 row.axe=(await new AxeBuilder({page}).analyze()).violations;row.tabs=[];for(let i=0;i<10;i++){await page.keyboard.press('Tab');row.tabs.push(await page.evaluate(()=>{const e=document.activeElement,s=getComputedStyle(e);return {tag:e.tagName,text:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,70),outline:s.outline,focusVisible:e.matches(':focus-visible')}}));}
 await page.screenshot({path:dest+'/'+name+'-'+width+'-'+colorScheme+'.png',fullPage:true});
 const menu=page.getByRole('button',{name:/open menu|toggle menu|menu/i}).first();if(await menu.isVisible()){await menu.focus();await page.keyboard.press('Enter');row.menu={afterOpen:await menu.getAttribute('aria-expanded'),dialogs:await page.getByRole('dialog').allTextContents()};await page.keyboard.press('Tab');row.menu.focus=await page.evaluate(()=>document.activeElement.outerHTML);await page.keyboard.press('Escape');row.menu.afterEscape=await menu.getAttribute('aria-expanded');row.menu.focusReturned=await menu.evaluate(e=>e===document.activeElement);}
 if(name==='dev-tools'){const input=page.getByRole('searchbox',{name:'Filter developer tools'});await input.focus();await page.keyboard.type('JWT');row.filter={value:await input.inputValue(),sections:await page.locator('main section').allTextContents()};await input.fill('zznomatch');row.filter.empty=await page.locator('main').innerText();await input.fill('');const search=page.getByRole('button',{name:/search/i}).first();await search.focus();await page.keyboard.press('Enter');row.search={dialogs:await page.getByRole('dialog').allTextContents(),focus:await page.evaluate(()=>document.activeElement.outerHTML)};await page.keyboard.press('Escape');row.search.closed=await page.getByRole('dialog').count()===0;row.search.focusReturned=await search.evaluate(e=>e===document.activeElement);}
 }catch(e){row.failure=e.stack;}finally{await ctx.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}console.log(name,width,colorScheme,row.failure||'captured');}
 }finally{if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await app.close();}
}
}finally{if(browser)await browser.close();await proxy.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}console.log('CLEANED');process.exit(0);
