import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const children = [];

function shutdown(code) {
  for (const child of children) child.kill();
  process.exit(code);
}

function run(args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) shutdown(code);
  });
  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

run([path.join(root, 'dist', 'server', 'index.js')]);
run([path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'client']);