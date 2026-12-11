// 月面穿模定量排查（调试用）：node tools/debug-lunar2.mjs
import { loadChromium, launch, serve, openPage } from 'file:///C:/Users/xihaoran/.codex/skills/motion-showreel/scripts/lib/browser.mjs';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const chromium = await loadChromium(root);
const { server, port } = await serve(root);
const browser = await launch(chromium);
const page = await openPage(browser, { port, rel: 'index.html', w: 1920, h: 1080, dpr: 1, query: '' });
const info = await page.evaluate(() => {
  const E = window.__S.E, T = E.terrain, mesh = T.mesh, g = mesh.geometry, pos = g.attributes.position, idx = g.index;
  const P = i => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const tri = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
  const surf = (x, z) => {
    for (let t = 0; t < idx.count; t += 3) {
      A[0] = pos.getX(idx.getX(t)); A[2] = pos.getZ(idx.getX(t));
      B[0] = pos.getX(idx.getX(t + 1)); B[2] = pos.getZ(idx.getX(t + 1));
      C[0] = pos.getX(idx.getX(t + 2)); C[2] = pos.getZ(idx.getX(t + 2));
      const d = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      if (Math.abs(d) < 1e-12) continue;
      const w0 = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / d;
      const w1 = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / d;
      const w2 = 1 - w0 - w1;
      if (w0 >= -1e-9 && w1 >= -1e-9 && w2 >= -1e-9)
        return w0 * pos.getY(idx.getX(t)) + w1 * pos.getY(idx.getX(t + 1)) + w2 * pos.getY(idx.getX(t + 2));
    }
    return null;
  };
  const out = { h0: E.h0, kids: [], path: [], cross: [], rovers: [] };
  for (const c of E.scene.children) {
    const o = { type: c.type, visible: c.visible };
    if (c.geometry && c.geometry.attributes && c.geometry.attributes.position) {
      const p = c.geometry.attributes.position; let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
      o.geo = c.geometry.type; o.count = p.count; o.min = mn.map(v => +v.toFixed(1)); o.max = mx.map(v => +v.toFixed(1));
      o.mat = c.material && c.material.type;
    }
    out.kids.push(o);
  }
  for (let z = 0; z <= 30; z += 2.5) out.path.push({ z, h: +T.h(0.35, z).toFixed(3), surf: +(surf(0.35, z)).toFixed(3) });
  for (let x = -60; x <= 60; x += 6) out.cross.push({ x, h: +T.h(x, 21).toFixed(2), surf: +(surf(x, 21)).toFixed(2) });
  for (const t of [96, 102, 108, 114]) {
    window.render(t);
    E.rover.group.updateMatrixWorld(true);
    const m = E.rover.group.matrixWorld.elements;
    out.rovers.push({ t, x: +m[12].toFixed(3), y: +m[13].toFixed(3), z: +m[14].toFixed(3), surf: +(surf(m[12], m[14])).toFixed(3), h: +T.h(m[12], m[14]).toFixed(3) });
  }
  return out;
});
console.log(JSON.stringify(info));
await browser.close(); server.close();
