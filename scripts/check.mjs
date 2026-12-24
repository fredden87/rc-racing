// npm run check: typecheck, lint, tests and build side by side. Prints each result when all are done, fails if any did.
import { spawn } from 'node:child_process';

const jobs = ['typecheck', 'lint', 'test', 'bundle'].map(
  (name) =>
    new Promise((done) => {
      const started = Date.now();
      const p = spawn('npm', ['run', '--silent', name], { shell: process.platform === 'win32' });
      let text = '';
      p.stdout.on('data', (d) => (text += d));
      p.stderr.on('data', (d) => (text += d));
      p.on('close', (code) => done({ name, code, text, seconds: ((Date.now() - started) / 1000).toFixed(0) }));
    }),
);
const results = await Promise.all(jobs);
for (const r of results) {
  const lines = r.text.trim().split('\n');
  console.log(`${r.code === 0 ? 'ok  ' : 'FAIL'} ${r.name} (${r.seconds} s)`);
  console.log((r.code === 0 ? lines.slice(-6) : lines).map((l) => `     ${l}`).join('\n'));
}
process.exitCode = results.some((r) => r.code !== 0) ? 1 : 0;
