import { spawn } from 'node:child_process';
import { createServer } from 'vite';

const server = await createServer();
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 4827;
const devUrl = `http://localhost:${port}`;

// Build electron main & preload into CJS
await new Promise((resolve, reject) => {
  const tsc = spawn('pnpm', ['exec', 'tsc', '-p', 'tsconfig.electron.json'], {
    stdio: 'inherit',
  });
  tsc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('tsc failed'))));
});

const fs = await import('node:fs');
if (fs.existsSync('dist-electron/main.js')) {
  fs.renameSync('dist-electron/main.js', 'dist-electron/main.cjs');
}
if (fs.existsSync('dist-electron/preload.js')) {
  fs.renameSync('dist-electron/preload.js', 'dist-electron/preload.cjs');
}

const electronBin = (await import('electron')).default;
const proc = spawn(electronBin, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: devUrl },
});

proc.on('exit', async () => {
  await server.close();
  process.exit(0);
});
