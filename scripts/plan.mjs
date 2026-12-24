// Draws a plan of every track to screenshots/plan-<id>.svg: node scripts/plan.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { TRACKS, buildTrack } = await server.ssrLoadModule('/src/features/tracks/index.ts');
mkdirSync('screenshots', { recursive: true });
for (const def of TRACKS) {
  const t0 = performance.now();
  const t = buildTrack(def);
  const ms = Math.round(performance.now() - t0);
  const p = {};
  const g = t.ground;
  const line = (offset) => {
    let d = '';
    for (let s = 0; s < t.center.length; s += 0.3) {
      t.center.at(s, p);
      const o = offset(s);
      d += `${d ? 'L' : 'M'}${(p.x + p.tz * o).toFixed(2)} ${(-(p.z - p.tx * o)).toFixed(2)}`;
    }
    return d + 'Z';
  };
  const w = (g.cols - 1) * g.cell;
  const h = (g.rows - 1) * g.cell;
  let relief = '';
  for (let x = 0; x < w; x += 0.25)
    for (let z = 0; z < h; z += 0.25) {
      const y = g.heightAt(g.originX + x, g.originZ + z);
      const v = Math.max(0, Math.min(255, Math.round(110 + y * 200)));
      relief += `<rect x="${g.originX + x}" y="${-(g.originZ + z) - 0.25}" width=".26" height=".26" fill="rgb(${v},${v},${v})"/>`;
    }
  const walls = t.barriers.all.map((b) => `M${b.ax} ${-b.az}L${b.bx} ${-b.bz}`).join('');
  const dots = [...t.grid.map((s) => [s, 'cyan']), ...t.pit.boxes.map((s) => [s, 'yellow'])]
    .map(([s, c]) => `<circle cx="${s.x}" cy="${-s.z}" r=".18" fill="${c}"/>`)
    .join('');
  const names = def.nodes.map((n, i) => `<text x="${n.x}" y="${-n.z}" font-size=".9" fill="#ff0">${i}</text>`).join('');
  writeFileSync(
    `screenshots/plan-${def.id}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" viewBox="${g.originX} ${-(g.originZ + h)} ${w} ${w}">${relief}<path d="${line(() => 0)}" fill="none" stroke="#fff" stroke-width=".05"/><path d="${line((s) => t.racing.offsetAt(s))}" fill="none" stroke="#0f0" stroke-width=".09"/><path d="${walls}" stroke="red" stroke-width=".08"/>${dots}${names}</svg>`,
  );
  console.log(def.id, `length ${t.center.length.toFixed(1)} m, ${g.cols}x${g.rows}, built in ${ms} ms, ${t.barriers.all.length} barriers`);
}
await server.close();
