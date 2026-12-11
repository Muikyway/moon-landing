// 停泊轨道镜头云层参数中间档对照（调试用）：node tools/debug-earth4.mjs
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const T = 34.6;
const shot = async (name, fn) => {
  await page.evaluate(tt => window.render(tt), T);
  if (fn) await page.evaluate(fn);
  await page.evaluate(tt => window.render(tt), T);
  await page.screenshot({ path: root + 'qa/stills/' + name + '.png' });
};
await shot('dbg4_lod55', () => { const u = window.__S.L.earth.surf.material.uniforms; u.uCloudLod.value = 5.5; u.uCloudMix.value = 0.34; });
await shot('dbg4_lod60', () => { const u = window.__S.L.earth.surf.material.uniforms; u.uCloudLod.value = 6.0; u.uCloudMix.value = 0.28; });
await shot('dbg4_lod52', () => { const u = window.__S.L.earth.surf.material.uniforms; u.uCloudLod.value = 5.2; u.uCloudMix.value = 0.4; });
await browser.close(); server.close();
