// One command starts both services; Expo starts only after proxy readiness.
const {spawn} = require('node:child_process');
const path = require('node:path');
const {startProxy} = require('./web-proxy.cjs');

async function main() {
  const manifestPath = require.resolve('expo/package.json');
  const manifest = require(manifestPath);
  const cli = path.resolve(path.dirname(manifestPath), typeof manifest.bin === 'string' ? manifest.bin : manifest.bin.expo);
  const proxy = await startProxy();
  const args = process.argv.slice(2);
  const child = spawn(process.execPath, [cli, 'start', '--web', '--localhost', '--port', '8081', ...args], {
    cwd: __dirname, stdio: 'inherit', env: {...process.env}, windowsHide: false
  });
  const stop = () => {proxy.close(); if (!child.killed) child.kill();};
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  child.once('error', error => {console.error('Expo failed to start:',error.message); proxy.close(); process.exitCode=1;});
  child.once('exit', (code, signal) => {proxy.close(); process.exitCode=code ?? (signal==='SIGINT'?0:1);});
  console.log('Open http://localhost:8081 after Expo is ready. Keep this terminal open.');
}
main().catch(error => {
  console.error('Web startup failed:', error.message);
  if (error.code === 'EADDRINUSE') console.error('Port 8082 is busy. Stop the old proxy/other process and rerun npm run web.');
  else if (error.code === 'MODULE_NOT_FOUND') console.error('Run npm install first.');
  process.exitCode = 1;
});
