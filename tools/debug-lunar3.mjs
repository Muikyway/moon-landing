// 月面平整度与机位净空复查（调试用）：node tools/debug-lunar3.mjs
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const info = await page.evaluate(() => {
  const E = window.__S.E, T = E.terrain, h0 = E.h0;
  const out = { site: T.site, siteBase: T.siteBase, h0 };
  // 车辙走廊平整度
  let cmax = 0, cmin = 1e9, cmaxZ = 0;
  for (let z = 0; z <= 30; z += 0.25) for (const x of [-0.15, 0.35, 0.85]) {
    const d = Math.abs(T.h(x, z) - h0);
    if (d > cmax) { cmax = d; cmaxZ = z; }
    cmin = Math.min(cmin, T.h(x, z));
  }
  out.corridor = { maxDev: +cmax.toFixed(4), atZ: cmaxZ };
  // 着陆器四个足垫
  out.feet = [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + Math.PI / 4; const x = Math.cos(a) * 3.15, z = Math.sin(a) * 3.15; return +(T.h(x, z) - h0).toFixed(4); });
  // 横断面
  out.cross = [];
  for (let x = -60; x <= 60; x += 12) out.cross.push({ x, dh: +(T.h(x, 21) - h0).toFixed(2) });
  // 机位净空
  let worst = { clear: 1e9 }, worstRover = { clear: 1e9 };
  for (let t = 72; t <= 120; t += 0.5) {
    window.render(t);
    const c = window.__cam.position, cl = c.y - T.h(c.x, c.z);
    if (cl < worst.clear) worst = { t, clear: +cl.toFixed(3), cam: [+c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)] };
    const rp = E.rover.group.position, rl = rp.y - T.h(rp.x, rp.z);
    if (rl < worstRover.clear) worstRover = { t, clear: +rl.toFixed(4), z: +rp.z.toFixed(2) };
  }
  out.worstCam = worst; out.worstRover = worstRover;
  return out;
});
console.log(JSON.stringify(info));
await browser.close(); server.close();
