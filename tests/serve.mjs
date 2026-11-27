import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { resolve, sep, extname } from 'node:path';

const port = Number(process.env.SCHEMAFLOW_TEST_PORT ?? 4173);
const subpath = '/schemaflow/';
const root = resolve('dist/schemaflow/browser');
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.ttf': 'font/ttf', '.map': 'application/json',
};

createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (!pathname.startsWith(subpath)) throw new Error('Not found');
    const file = resolve(root, pathname.slice(subpath.length) || 'index.html');
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw new Error('Not found');
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + subpath));
