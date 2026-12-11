// 打印停泊轨道镜头里地球的状态（调试用）：node tools/debug-earth.mjs [t]
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const t = +(process.argv[2] || 36);
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
await page.evaluate(tt => window.render(tt), t);
const info = await page.evaluate(() => {
  const E = window.__S.L.earth, g = E.surf.geometry, uv = g.attributes.uv;
  let umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
  const u = E.surf.material.uniforms;
  const tex = k => { const x = u[k].value, im = x && x.image; return { w: im && im.width, h: im && im.height, min: x && x.minFilter, mag: x && x.magFilter, wrapS: x && x.wrapS, wrapT: x && x.wrapT, mip: x && x.generateMipmaps, cs: x && x.colorSpace }; };
  const c = window.__cam;
  return {
    radius: g.parameters && g.parameters.radius, segs: g.parameters && [g.parameters.widthSegments, g.parameters.heightSegments],
    uvCount: uv.count, u: [umin, umax], v: [vmin, vmax],
    day: tex('uDay'), clouds: tex('uClouds'), night: tex('uNight'), spec: tex('uSpec'),
    cloudLod: u.uCloudLod && u.uCloudLod.value,
    pos: E.group.position.toArray(), cam: c.position.toArray(), up: c.up.toArray(),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close(); server.close();
