// 打印某段时间内相机位置（调试用）：node tools/debug-cam.mjs <t0> <t1> [step]
import { loadChromium, launch, serve, resolveTarget, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const t0 = +(process.argv[2] || 96), t1 = +(process.argv[3] || 97), step = +(process.argv[4] || 1 / 30);
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const out = [];
for (let t = t0; t <= t1 + 1e-6; t += step) {
  await page.evaluate(tt => window.render(tt), t);
  const p = await page.evaluate(() => { const c = window.__cam; return c ? [c.position.x, c.position.y, c.position.z] : null; });
  out.push({ t: +t.toFixed(3), p });
}
await browser.close(); server.close();
let prev = null;
for (const o of out) {
  const d = prev ? Math.hypot(o.p[0] - prev[0], o.p[1] - prev[1], o.p[2] - prev[2]) : 0;
  console.log(o.t.toFixed(3), o.p.map(v => v.toFixed(3)).join(' '), 'step', d.toFixed(3));
  prev = o.p;
}
