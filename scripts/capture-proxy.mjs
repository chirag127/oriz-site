// Disposable deny-only browser proxy. Never connects to destinations or records URLs/bodies.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

export async function startCaptureProxy() {
  const token = randomBytes(32).toString('hex');
  const denials = [];
  const sockets = new Set();
  let active = null;
  let changedAt = Date.now();
  const record = (category, method, owner = active) => {
    const normalized = ['GET', 'HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE', 'CONNECT'].includes(method) ? method : 'OTHER';
    const previous = denials.find(item => item.owner === owner && item.category === category && item.method === normalized);
    if (previous) previous.count++;
    else denials.push({ owner, category, method: normalized, count: 1 });
    if (owner !== null && owner === active) changedAt = Date.now();
  };
  const quiet = () => new Promise((resolve, reject) => {
    const deadline = Date.now() + 5000;
    const check = () => {
      if (Date.now() - changedAt >= 500) resolve();
      else if (Date.now() >= deadline) reject(new Error('Proxy traffic did not settle.'));
      else setTimeout(check, Math.max(1, 500 - (Date.now() - changedAt)));
    };
    check();
  });
  const server = createServer(async (request, response) => {
    // Origin-form controls come only from the runner VM, never a routed browser page.
    if (request.url?.startsWith('/control/') && request.headers.authorization === `Bearer ${token}` && request.method === 'POST') {
      try {
        const owner = request.url.slice('/control/'.length);
        if (!/^[a-z0-9-]+\/(?:desktop|mobile)-(?:light|dark)$/.test(owner)) throw new Error('Invalid capture owner.');
        if (request.headers['x-capture-action'] === 'begin') {
          if (active !== null) throw new Error('Previous proxy owner was not released.');
          active = owner;
          changedAt = Date.now();
        } else if (['finish', 'release'].includes(request.headers['x-capture-action'])) {
          if (active !== owner && !(active === null && request.headers['x-capture-action'] === 'release')) throw new Error('Proxy owner mismatch.');
          try {
            await quiet();
          } finally {
            // A failed settle still releases this owner; it remains a failed capture.
            for (const socket of sockets) if (socket !== request.socket) socket.destroy();
            active = null;
          }
        } else throw new Error('Unknown proxy control action.');
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(denials.filter(item => item.owner === owner)));
      } catch {
        response.writeHead(409); response.end('Capture proxy control failed.');
      }
      request.resume();
      return;
    }
    record('http', request.method);
    response.writeHead(403, { Connection: 'close', 'Content-Length': '0' });
    response.end();
    request.resume();
  });
  server.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  server.on('connect', (_request, socket) => {
    // CONNECT has no page identity. Browser background traffic also uses it;
    // keep it as a failing run-level denial, never invent a variant attribution.
    record('connect', 'CONNECT', null);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  });
  server.on('upgrade', (request, socket) => {
    record('websocket', request.method);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  });
  server.on('clientError', (_error, socket) => {
    record('malformed', 'OTHER', null);
    socket.destroy();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`, token, denials,
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  };
}
