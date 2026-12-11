// 片尾右上角块状排查：node tools/debug-lunar4.mjs
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const shot = async (name, t, fn) => {
  await page.evaluate(tt => window.render(tt), t);
  if (fn) await page.evaluate(fn);
  await page.evaluate(tt => window.render(tt), t);
  await page.screenshot({ path: root + 'qa/stills/' + name + '.png' });
};
await shot('dbgE_119_base', 119.5, null);
await shot('dbgE_119_nofar', 119.5, () => { window.__S.E.terrain.farMesh.visible = false; });
await shot('dbgE_119_nomain', 119.5, () => { window.__S.E.terrain.farMesh.visible = true; window.__S.E.terrain.mesh.visible = false; });
// 主网格方形范围与远景网格在方形角落的高度差
const info = await page.evaluate(() => {
  const T = window.__S.E.terrain, fp = T.farMesh.geometry.attributes.position, mp = T.mesh.geometry.attributes.position;
  let mainMax = 0, farMin = 1e9, farMax = -1e9;
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i); mainMax = Math.max(mainMax, Math.max(Math.abs(x), Math.abs(z))); }
  for (let i = 0; i < fp.count; i++) { farMin = Math.min(farMin, fp.getY(i)); farMax = Math.max(farMax, fp.getY(i)); }
  // 方形角落：主网格 vs 远景网格在同一位置的高度差
  const rows = [];
  for (const [x, z] of [[1300, 1300], [1200, 1200], [1000, 1000], [1300, 0], [0, 1300], [900, 1300], [1300, 900]]) {
    rows.push({ x, z, main: +T.h(x, z).toFixed(2), farFn: +T.far(x + T.site.x, z + T.site.z).toFixed(2), rr: +Math.hypot(x, z).toFixed(0) });
  }
  return { mainSquareHalf: mainMax, farY: [farMin, farMax], site: T.site, rows };
});
console.log(JSON.stringify(info, null, 1));
await browser.close(); server.close();
