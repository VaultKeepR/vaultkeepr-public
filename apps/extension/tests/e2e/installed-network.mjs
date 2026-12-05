import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fixtureResponse } from './fixtures/installed-pages.mjs';
import { withDeadline } from './installed-marionette.mjs';

const require = createRequire(import.meta.url);

export async function createFixtureFirewall({ timeout = 30_000, cleanupTimeout = 5_000, journal } = {}) {
  // Only the application fixture is bundled. Never bundle or inject content.js.
  const { build } = require('esbuild');
  const result = await withDeadline('fixture-react.esbuild', timeout, () => build({
    entryPoints: [fileURLToPath(new URL('./fixtures/installed-react.jsx', import.meta.url))],
    bundle: true, write: false, platform: 'browser', format: 'iife', target: 'es2022',
    define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'silent',
  }), { journal });
  const bundle = result.outputFiles[0].text;
  const requests = [];
  const sockets = new Set();
  const server = http.createServer((request, response) => {
    let url;
    try { url = new URL(request.url, `http://${request.headers.host}`); }
    catch { response.writeHead(400); response.end('Invalid URL'); return; }
    const fixture = ['GET', 'HEAD'].includes(request.method) ? fixtureResponse(url, bundle) : null;
    requests.push({ method: request.method, host: url.host, path: url.pathname, allowed: Boolean(fixture) });
    request.resume(); // Never save bodies, even when they are synthetic.
    if (!fixture) {
      response.writeHead(403, { 'Content-Type': 'text/plain', 'Connection': 'close' });
      response.end('Installed-extension test: outbound network denied');
      return;
    }
    response.writeHead(fixture.status, {
      'Content-Type': `${fixture.type}; charset=utf-8`, 'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*', 'Connection': 'close',
    });
    response.end(request.method === 'HEAD' ? '' : fixture.body);
  });
  // Never open an upstream connection. HTTPS and websocket egress are denied.
  server.on('connect', (request, socket) => {
    requests.push({ method: 'CONNECT', host: request.url, path: '', allowed: false });
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  });
  server.on('upgrade', (request, socket) => {
    requests.push({ method: 'UPGRADE', host: request.headers.host, path: '', allowed: false });
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  });
  server.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('clientError', (_error, socket) => socket.destroy());
  await withDeadline('fixture-proxy.listen', timeout, () => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  }), { journal });
  const port = server.address().port;
  return {
    port, proxy: `http://127.0.0.1:${port}`, requests,
    reactVersion: require('react/package.json').version,
    reactDOMVersion: require('react-dom/package.json').version,
    bundle,
    async close() {
      const closed = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      for (const socket of sockets) socket.destroy();
      await withDeadline('fixture-proxy.server.close', cleanupTimeout, () => closed, { journal });
    },
  };
}
