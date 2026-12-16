async page => {
  const out = {};
  for (const [w,h] of [[390,844],[1280,900]]) {
    await page.setViewportSize({width:w,height:h});
    await page.goto('http://127.0.0.1:4399/guides/');
    await page.addScriptTag({path: 'C:/Windows/TEMP/axe-tmp/node_modules/axe-core/axe.min.js'});
    const r = await page.evaluate(async () => { const r = await axe.run(); return r.violations.map(v => ({id:v.id, impact:v.impact, n:v.nodes.length, t:v.nodes.slice(0,2).map(n=>n.target.join(' '))})); });
    out[w] = r;
    await page.screenshot({path: 'guidesidx-' + w + '.png'});
  }
  return JSON.stringify(out);
}
