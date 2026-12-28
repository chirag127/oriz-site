import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {startCaptureProxy} from '../scripts/capture-proxy.mjs';
const root='C:/ws/repos/own/public/oriz-site',dest=root+'/.playwright-cli/vivid-proof';await mkdir(dest,{recursive:true});
const req=createRequire(root+'/site/package.json'),{chromium}=req('playwright'),AxeBuilder=req('@axe-core/playwright').default;
const proxy=await startCaptureProxy(),results=[];let browser;
try{browser=await chromium.launch({proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
for(const width of [1280,390])for(const colorScheme of ['light','dark']){
 const origin='http://127.0.0.1:4340',row={width,colorScheme,blocked:[],errors:[]};results.push(row);
 const context=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block',reducedMotion:'reduce'});
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():(row.blocked.push(new URL(route.request().url()).origin),route.abort()));
 const page=await context.newPage();page.on('pageerror',e=>row.errors.push(e.message));
 try{assert.equal((await page.goto(origin+'/',{waitUntil:'networkidle'})).status(),200);
 row.surface=await page.evaluate(()=>({theme:document.documentElement.className,width:innerWidth,scroll:document.documentElement.scrollWidth,background:getComputedStyle(document.body).getPropertyValue('--background').trim(),primary:getComputedStyle(document.body).getPropertyValue('--primary').trim(),meta:document.querySelector('meta[name="theme-color"]').content}));
 assert.equal(row.surface.background,colorScheme==='dark'?'#171122':'#fffaf5');assert.equal(row.surface.primary,colorScheme==='dark'?'#c4a1ff':'#6d28d9');assert.equal(row.surface.meta,row.surface.background);assert.ok(row.surface.scroll<=width);
 row.axe=(await new AxeBuilder({page}).analyze()).violations;assert.deepEqual(row.axe,[]);
 await page.screenshot({path:dest+'/'+width+'-'+colorScheme+'.png',fullPage:true});
 await page.keyboard.press('Tab');row.focus=await page.evaluate(()=>({text:document.activeElement.textContent,outline:getComputedStyle(document.activeElement).outlineStyle}));assert.notEqual(row.focus.outline,'none');
 await page.screenshot({path:dest+'/'+width+'-'+colorScheme+'-focus.png'});
 await page.emulateMedia({forcedColors:'active'});row.forced=await page.locator('.home-action-primary').evaluate(e=>({border:getComputedStyle(e).borderTopStyle,background:getComputedStyle(document.querySelector('.home-hero')).backgroundImage}));assert.equal(row.forced.background,'none');assert.equal(row.forced.border,'solid');assert.deepEqual(row.errors,[]);
 }catch(e){row.failure=e.message;}finally{await context.close();}console.log(width,colorScheme,row.failure||'PASS');
}
}finally{if(browser)await browser.close();await proxy.close();await writeFile(dest+'/results.json',JSON.stringify({results,proxyDenials:proxy.denials},null,2));}if(results.some(r=>r.failure))process.exitCode=1;
