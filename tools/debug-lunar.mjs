// 月面穿模排查（调试用）：node tools/debug-lunar.mjs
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
await shot('dbgL_108_base', 108, null);
await shot('dbgL_108_nofar', 108, () => { window.__S.E.terrain.farMesh.visible = false; });
await shot('dbgL_87_nofar', 87, null);
const info = await page.evaluate(() => {
  const E = window.__S.E, T = E.terrain, fp = T.farMesh.geometry.attributes.position;
  const farAt = (x, z) => {
    const cx = Math.floor(x / 150) * 150, cz = Math.floor(z / 150) * 150;
    const get = (vx, vz) => { for (let i = 0; i < fp.count; i++) if (Math.abs(fp.getX(i) - vx) < 1 && Math.abs(fp.getZ(i) - vz) < 1) return fp.getY(i); return null; };
    return { cell: [cx, cz], y00: get(cx, cz), y10: get(cx + 150, cz), y01: get(cx, cz + 150), y11: get(cx + 150, cz + 150) };
  };
  const rows = [];
  for (const z of [0, 5, 10, 15, 20, 26]) rows.push({ z, hMain: +T.h(0.35, z).toFixed(3), farCell: farAt(0.35, z) });
  return { h0: E.h0, farPos: T.farMesh.position.toArray(), meshPos: T.mesh.position.toArray(), rows };
});
console.log(JSON.stringify(info, null, 1));
await browser.close(); server.close();
