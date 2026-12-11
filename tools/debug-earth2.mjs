// 停泊轨道镜头地球的分项排查（调试用）：node tools/debug-earth2.mjs
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const shot = async (name, fn) => {
  await page.evaluate(tt => window.render(tt), 36);
  if (fn) await page.evaluate(fn);
  await page.evaluate(() => window.render(36));
  await page.screenshot({ path: root + 'qa/stills/' + name + '.png' });
};
await shot('dbg_base', null);
await shot('dbg_nosurf', () => { window.__S.L.earth.surf.visible = false; });
await shot('dbg_noatmo', () => { const E = window.__S.L.earth; E.surf.visible = true; E.atmo.visible = false; });
await shot('dbg_lod8', () => { const E = window.__S.L.earth; E.atmo.visible = true; E.surf.material.uniforms.uCloudLod.value = 8; });
await browser.close(); server.close();
