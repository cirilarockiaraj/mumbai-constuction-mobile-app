const {test} = require('node:test');
const assert = require('node:assert/strict');
const {startProxy} = require('./web-proxy.cjs');
test('proxy health, CORS preflight, origin protection, and port conflicts', async () => {
  const proxy = await startProxy();
  try {
    const health = await fetch('http://localhost:8082/health');
    assert.equal(health.status,200);
    assert.equal((await health.json()).service,'mumbai-admin-web-proxy');
    const preflight = await fetch('http://localhost:8082/api/admin/login',{method:'OPTIONS',headers:{Origin:'http://localhost:8081','Access-Control-Request-Method':'POST'}});
    assert.equal(preflight.status,204);
    assert.equal(preflight.headers.get('access-control-allow-origin'),'http://localhost:8081');
    assert.equal(preflight.headers.get('access-control-allow-credentials'),'true');
    assert.equal((await fetch('http://localhost:8082/api/admin/login',{method:'POST',headers:{Origin:'https://example.org'}})).status,403);
    assert.equal((await fetch('http://localhost:8082/api/admin/login',{method:'POST'})).status,403);
    assert.equal((await fetch('http://localhost:8082/other')).status,403);
    await assert.rejects(startProxy(), {code:'EADDRINUSE'});
  } finally {proxy.close();}
});
