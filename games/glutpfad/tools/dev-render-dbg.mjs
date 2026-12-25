import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://localhost:8102/dev/render.html?manual=1&hud=0&quality=medium');
await page.waitForFunction(() => window.__r?.ready === true);
const r = await page.evaluate(() => {
  __r.setEnv('storm'); __r.setWeather('rain', 1); __r.faceSun(60, 5.4, 0.14); __r.step(120, 1 / 30);
  const out = [];
  __r.weather.root.traverse((o) => { if (o.isMesh) out.push({ vis: o.visible, inst: o.geometry.instanceCount, defines: o.material.defines,
    level: o.material.uniforms.uLevel.value, vel: o.material.uniforms.uVel.value.toArray(), center: o.material.uniforms.uCenter.value.toArray(),
    box: o.material.uniforms.uBox.value.toArray(), alpha: o.material.uniforms.uAlpha.value, light: o.material.uniforms.uLight.value.toArray(),
    size: o.material.uniforms.uSize.value.toArray(), streak: o.material.uniforms.uStreak.value }); });
  const before = __r.renderer.three.info.render.calls;
  return { out, calls: __r.renderer.stats.calls, cam: __r.G.camera.position.toArray() };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
