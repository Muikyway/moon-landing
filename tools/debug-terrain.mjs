// 调试：采样某一时刻相机到月球车之间的高度场（仅开发期检查，不参与成片）
import { loadChromium, launch, serve, resolveTarget, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = 'D:/program/space/change4';
const target = resolveTarget(root);
const chromium = await loadChromium(target.root);
const { server, port } = await serve(target.root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: target.rel, w: 1920, h: 1080, dpr: 1, query: '', init: null });
const times = process.argv.slice(2).map(Number);
const out = [];
for (const t of times) {
  const r = await page.evaluate(async (t) => {
    await window.render(t);
    const S = window.__S, E = S.E, cam = window.__cam, rp = E.rover.group.position;
    const line = [];
    for (let s = 0; s <= 1.0001; s += 0.1) {
      const x = cam.position.x + (rp.x - cam.position.x) * s, z = cam.position.z + (rp.z - cam.position.z) * s;
      const y = cam.position.y + (rp.y + 0.8 - cam.position.y) * s;
      line.push({ s: +s.toFixed(2), lineY: +y.toFixed(2), terr: +E.terrain.h(x, z).toFixed(2), x: +x.toFixed(2), z: +z.toFixed(2) });
    }
    return { t, cam: cam.position.toArray().map(v => +v.toFixed(2)), rover: rp.toArray().map(v => +v.toFixed(2)), line };
  }, t);
  out.push(r);
}
console.log(JSON.stringify(out));
await browser.close(); server.close(); process.exit(0);
