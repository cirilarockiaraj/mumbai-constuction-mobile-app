const https = require('node:https');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const upstream = 'https://api.mumbai-construction.com';

config.server.enhanceMiddleware = middleware => (req, res, next) => {
    const host = req.headers.host ?? '';
    const path = req.url ?? '';
    if (!path.startsWith('/api/') || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) {
        return middleware(req, res, next);
    }

    const origin = req.headers.origin;
    const fetchSite = req.headers['sec-fetch-site'];
    if ((origin && origin !== 'http://' + host) || (fetchSite && fetchSite !== 'same-origin')) {
        res.writeHead(403).end();
        return;
    }

    const headers = {};
    for (const name of ['content-type', 'content-length', 'x-file-name']) {
        if (req.headers[name] !== undefined) headers[name] = req.headers[name];
    }
    const session = req.headers.cookie?.split(';').map(cookie => cookie.trim())
        .find(cookie => cookie.startsWith('admin_token='));
    if (session) headers.cookie = session;

    const fail = () => {
        if (res.headersSent) return res.destroy();
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unable to reach the admin API' }));
    };
    const proxy = https.request(upstream, { path, method: req.method, headers }, response => {
        const responseHeaders = { 'Cache-Control': 'no-store' };
        for (const name of ['content-type', 'content-length', 'content-disposition']) {
            if (response.headers[name] !== undefined) responseHeaders[name] = response.headers[name];
        }
        const cookies = response.headers['set-cookie']?.filter(cookie => cookie.startsWith('admin_token='));
        if (cookies?.length) responseHeaders['set-cookie'] = cookies;
        res.writeHead(response.statusCode, responseHeaders);
        response.on('error', fail);
        response.pipe(res);
    });
    proxy.on('error', fail);
    proxy.setTimeout(30000, () => proxy.destroy());
    res.on('close', () => proxy.destroy());
    req.pipe(proxy);
};

module.exports = config;
