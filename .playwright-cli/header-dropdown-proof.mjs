import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { startCaptureProxy } from '../scripts/capture-proxy.mjs';
const root = 'C:/ws/repos/own/public/oriz-site';
const dest = `${root}/.playwright-cli/header-live-proof`;
await mkdir(dest, {recursive:true});
const require = createRequire(`${root}/site/package.json`);
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const proxy = await startCaptureProxy();
const results = [];
let browser;
try {
  browser = await chromium.launch({proxy:{server:proxy.url,bypass:'127.0.0.1'},args:['--disable-background-networking']});
  for (const width of [1280,900,390,320]) for (const colorScheme of ['light','dark']) {
    const origin = 'http://127.0.0.1:4341';
    const row = {width,colorScheme,blocked:[],errors:[],groups:[]};
    results.push(row);
    const context = await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block',reducedMotion:'reduce'});
    await context.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();row.blocked.push(new URL(route.request().url()).origin);return route.abort();});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror',error=>row.errors.push(error.message));
    try {
      assert.equal((await page.goto(origin,{waitUntil:'networkidle'})).status(),200);
      const header=page.locator('[data-oriz-header]');
      const desktop=header.getByRole('navigation',{name:'Sections',exact:true});
      const mobile=!(await desktop.isVisible());
      row.mobile=mobile;
      await page.screenshot({path:`${dest}/${width}-${colorScheme}-closed.png`});
      const opener=header.locator('summary[aria-label="Open menu"]');
      let region;
      if(mobile){await opener.focus();await page.keyboard.press('Enter');region=header.getByRole('navigation',{name:'Sections (menu)',exact:true});await region.waitFor({state:'visible'});}else region=desktop;
      for(const name of ['Tools','Guides','Explore']) {
        const trigger=region.locator('summary').filter({hasText:new RegExp(`^${name}$`)}).first();
        assert.equal(await trigger.count(),1,`${name} trigger exists`);
        const disclosure=trigger.locator('..');
        await trigger.focus();await page.keyboard.press('Enter');
        await page.waitForFunction(el=>el.open,await disclosure.elementHandle());
        const links=disclosure.getByRole('link');
        assert.ok(await links.count()>0,`${name} links available`);
        const hrefs=await links.evaluateAll(es=>es.map(e=>e.getAttribute('href')));
        assert.equal(new Set(hrefs).size,hrefs.length,`${name} no duplicate links`);
        if(name==='Tools')assert.ok(hrefs.includes('/tools/'));
        if(name==='Guides')assert.ok(hrefs.includes('/blog/'));
        await page.keyboard.press('Tab');
        assert.equal(await links.first().evaluate(el=>el===document.activeElement),true,`${name} Tab enters first link`);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await trigger.evaluate(el=>el===document.activeElement),true,`${name} Shift Tab returns trigger`);
        await page.keyboard.press('Tab');await page.keyboard.press('Escape');
        await page.waitForFunction(el=>!el.open,await disclosure.elementHandle());
        assert.equal(await trigger.evaluate(el=>el===document.activeElement),true,`${name} Escape restores opener`);
        if(mobile)assert.equal(await region.isVisible(),true,'Nested Escape retains mobile menu');
        await page.keyboard.press('Space');
        await page.waitForFunction(el=>el.open,await disclosure.elementHandle());
        row.groups.push({name,hrefs,keyboard:true});
        if(name==='Tools') {
          row.openAxe=(await new AxeBuilder({page}).analyze()).violations;
          assert.deepEqual(row.openAxe,[]);
          row.openGeometry=await disclosure.evaluate(el=>{const panel=el.querySelector('ul,nav,div');const r=panel.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth};});
          assert.ok(row.openGeometry.left>=0 && row.openGeometry.right<=width,row.openGeometry);
          await page.screenshot({path:`${dest}/${width}-${colorScheme}-tools-open.png`});
        }
        await page.keyboard.press('Escape');
      }
      const tools=region.locator('summary').filter({hasText:/^Tools$/}).first();
      const guides=region.locator('summary').filter({hasText:/^Guides$/}).first();
      await tools.click();await guides.click();
      assert.equal(await tools.locator('..').evaluate(el=>el.open),false,'Opening another group closes previous');
      const guidesElement=await guides.locator('..').elementHandle();
      await page.locator('main').click({position:{x:2,y:10}});
      assert.equal(await guidesElement.evaluate(el=>el.open),false,'Outside click closes dropdown');
      if(mobile && !(await region.isVisible())){await opener.click();await region.waitFor({state:'visible'});}
      await tools.focus();await page.keyboard.press('Enter');
      const toolsElement=await tools.locator('..').elementHandle();
      const search=header.locator('[data-oriz-palette-open]').first();
      await search.focus();
      await page.waitForFunction(el=>!el.open,toolsElement);
      assert.equal(await search.evaluate(el=>el===document.activeElement),true,'Focus-out does not steal focus');
      await page.keyboard.press('Enter');const dialog=page.getByRole('dialog');await dialog.waitFor({state:'visible'});
      await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-oriz-palette-open'));
      row.closedAxe=(await new AxeBuilder({page}).analyze()).violations;assert.deepEqual(row.closedAxe,[]);
      row.overflow=await page.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(row.overflow.scroll<=row.overflow.client);
      await page.emulateMedia({forcedColors:'active'});await search.focus();
      row.forced=await search.evaluate(el=>({outline:getComputedStyle(el).outlineStyle,width:getComputedStyle(el).outlineWidth}));
      assert.notEqual(row.forced.outline,'none');
      assert.deepEqual(row.errors,[]);assert.deepEqual(row.blocked,[]);
    } catch(error){row.failure=error.stack;} finally {await context.close();}
    console.log(width,colorScheme,row.failure??'PASS');
  }
} finally {
  if(browser)await browser.close();await proxy.close();
  await writeFile(`${dest}/results.json`,JSON.stringify({results,proxyDenials:proxy.denials,cleanup:true},null,2));
}
if(results.some(row=>row.failure))process.exitCode=1;
