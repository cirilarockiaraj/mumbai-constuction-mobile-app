// Local development only. Fixed HTTPS upstream; never expose this server publicly.
const http = require('node:http');
const https = require('node:https');
const origin = 'http://localhost:8081';
const upstream = 'https://api.mumbai-construction.com';

function createProxy() {
  return http.createServer((req, res) => {
    const host = req.headers.host;
    if (host !== 'localhost:8082' || (req.headers.origin && req.headers.origin !== origin)) {
      res.writeHead(403); return res.end('Forbidden');
    }
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-File-Name,Authorization',
      'Vary': 'Origin', 'Cache-Control': 'no-store'
    };
    if (req.url === '/health' && req.method === 'GET') {
      res.writeHead(200, {...cors, 'Content-Type':'application/json'});
      return res.end(JSON.stringify({ok:true, service:'mumbai-admin-web-proxy'}));
    }
    if (!req.url.startsWith('/api/') || req.url.includes('\\')) {
      res.writeHead(403, cors); return res.end('Forbidden');
    }
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin !== origin) {
      res.writeHead(403, cors); return res.end('Forbidden');
    }
    if (req.method === 'OPTIONS') {res.writeHead(204, cors); return res.end();}
    const target = new URL(upstream + req.url);
    if (target.origin !== upstream || !target.pathname.startsWith('/api/')) {
      res.writeHead(403, cors); return res.end('Forbidden');
    }
    const headers = {...req.headers, host:target.host};
    delete headers.connection; delete headers.referer; delete headers['accept-encoding'];
    const out = https.request(target, {method:req.method, headers}, remote => {
      const h = {...remote.headers, ...cors};
      delete h.connection; delete h['transfer-encoding'];
      // Keep the existing HttpOnly, Secure, SameSite=Strict session cookie.
      res.writeHead(remote.statusCode, h); remote.pipe(res);
    });
    out.setTimeout(60000, () => out.destroy(new Error('Upstream timeout')));
    out.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, {...cors, 'Content-Type':'application/json'});
        res.end(JSON.stringify({error:'Production API unavailable'}));
      } else res.destroy();
    });
    req.on('aborted', () => out.destroy());
    req.pipe(out);
  });
}

async function startProxy() {
  const servers = [];
  const bind = host => new Promise((resolve, reject) => {
    const server = createProxy();
    server.once('error', reject);
    server.listen(8082, host, () => {
      server.removeListener('error', reject);
      servers.push(server); resolve();
    });
  });
  try {
    await bind('127.0.0.1');
    // Windows/Chrome may resolve localhost to IPv6 first.
    try { await bind('::1'); }
    catch (err) { if (!['EAFNOSUPPORT','EADDRNOTAVAIL','EPROTONOSUPPORT'].includes(err.code)) throw err; }
  } catch (err) {
    servers.forEach(server => server.close()); throw err;
  }
  console.log('Local API proxy ready: http://localhost:8082/health');
  return {close: () => servers.forEach(server => {server.close(); server.closeAllConnections?.();})};
}
module.exports = {createProxy, startProxy};
if (require.main === module) startProxy().catch(err => {
  console.error('Cannot start local proxy:', err.message);
  process.exitCode = 1;
});
