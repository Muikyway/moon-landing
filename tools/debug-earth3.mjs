// 停泊轨道镜头云层块状的对照排查（调试用）：node tools/debug-earth3.mjs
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
await shot('dbg3_base', null);
await shot('dbg3_nocloud', () => { window.__S.L.earth.surf.material.uniforms.uCloudMix.value = 0; });
await shot('dbg3_aniso1', () => { const u = window.__S.L.earth.surf.material.uniforms; u.uCloudMix.value = 0.46; const c = u.uClouds.value; c.anisotropy = 1; c.needsUpdate = true; });
await shot('dbg3_lod65', () => { const u = window.__S.L.earth.surf.material.uniforms; u.uCloudLod.value = 6.5; });
const info = await page.evaluate(() => {
  const u = window.__S.L.earth.surf.material.uniforms, c = u.uClouds.value, d = u.uDay.value;
  return { cloud: { w: c.image.width, h: c.image.height, min: c.minFilter, mag: c.magFilter, mip: c.generateMipmaps, aniso: c.anisotropy },
           day: { w: d.image.width, h: d.image.height, min: d.minFilter, aniso: d.anisotropy }, lod: u.uCloudLod.value, mix: u.uCloudMix.value };
});
console.log(JSON.stringify(info));
await browser.close(); server.close();
