import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

assert.ok(existsSync('dist/index.html'), 'dist/index.html must exist before smoke test');

const port = 4319;
const child = spawn(
  process.execPath,
  ['./node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--host', '127.0.0.1'],
  {
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'pipe',
  }
);

let output = '';
child.stdout.on('data', (data) => {
  output += data;
});
child.stderr.on('data', (data) => {
  output += data;
});

try {
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error(`Vite preview exited: ${output}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.status === 200) {
        const html = await response.text();
        assert.ok(html.includes('<div id="root">'), 'Root container must be present in index.html');
        ready = true;
        break;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  assert.ok(ready, `Vite preview unavailable: ${output}`);

  const logoRes = await fetch(`http://127.0.0.1:${port}/brand/logo-primary-dark.png`, {
    signal: AbortSignal.timeout(1500),
  });
  assert.equal(logoRes.status, 200, 'Brand asset must be served cleanly');

  console.log('Production smoke: Vite SPA dist/index.html and brand assets served with HTTP 200.');
} finally {
  child.kill();
}
