const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { handler } = require('../netlify/functions/pnsr-api');

const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');
const appPort = Number(process.env.PNSR_DEV_PORT || 4200);
const angularPort = 4300;

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#') || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const appServer = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');

  if (!url.pathname.startsWith('/api/pnsr')) {
    const proxyRequest = http.request({
      hostname: '127.0.0.1',
      port: angularPort,
      path: request.url,
      method: request.method,
      headers: { ...request.headers, host: `localhost:${angularPort}` },
    }, (proxyResponse) => {
      response.writeHead(proxyResponse.statusCode || 502, proxyResponse.headers);
      proxyResponse.pipe(response);
    });
    proxyRequest.on('error', () => {
      response.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Angular dev server is unavailable.');
    });
    request.pipe(proxyRequest);
    return;
  }

  try {
    const body = request.method === 'POST' ? await readRequestBody(request) : undefined;
    const result = await handler({
      path: url.pathname,
      httpMethod: request.method,
      headers: request.headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body,
    });
    response.writeHead(result.statusCode, result.headers);
    response.end(result.body);
  } catch (error) {
    response.writeHead(500, { 'content-type': 'application/json' });
    response.end(JSON.stringify({
      success: false,
      errors: [error instanceof Error ? error.message : 'Error del proxy PNSR local.'],
    }));
  }
});

appServer.on('upgrade', (request, socket, head) => {
  const proxyRequest = http.request({
    hostname: '127.0.0.1',
    port: angularPort,
    path: request.url,
    headers: { ...request.headers, host: `localhost:${angularPort}` },
  });
  proxyRequest.on('upgrade', (response, proxySocket, proxyHead) => {
    socket.write(`HTTP/${response.httpVersion} ${response.statusCode} ${response.statusMessage}\r\n`);
    for (const [name, value] of Object.entries(response.headers)) {
      socket.write(`${name}: ${Array.isArray(value) ? value.join(', ') : value}\r\n`);
    }
    socket.write('\r\n');
    if (proxyHead.length) socket.write(proxyHead);
    if (head.length) proxySocket.write(head);
    proxySocket.pipe(socket);
    socket.pipe(proxySocket);
  });
  proxyRequest.on('error', () => socket.destroy());
  proxyRequest.end();
});

appServer.on('error', (error) => {
  console.error(`No se pudo iniciar la aplicación local en el puerto ${appPort}: ${error.message}`);
  if (error.code === 'EADDRINUSE') {
    console.error('Detén el servidor anterior que ocupa localhost:4200 y vuelve a ejecutar npm start.');
  }
  process.exitCode = 1;
});

appServer.listen(appPort, '127.0.0.1', () => {
  console.log(`Aplicación local con proxy PNSR: http://localhost:${appPort}`);
  const angularCli = path.join(root, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const args = ['serve', '--port', String(angularPort), '--host', '127.0.0.1'];
  if (process.argv[2]) args.push('--configuration', process.argv[2]);
  const angular = spawn(process.execPath, [angularCli, ...args], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });

  const shutdown = () => {
    angular.kill();
    appServer.close();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  angular.on('exit', (code) => {
    appServer.close();
    process.exitCode = code ?? 0;
  });
});
