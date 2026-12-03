const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { handler } = require('../netlify/functions/pnsr-api');

const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');
const port = Number(process.env.PNSR_PROXY_PORT || 4201);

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

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/pnsr')) {
    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ success: false, errors: ['Ruta PNSR no encontrada.'] }));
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

server.on('error', (error) => {
  console.error(`No se pudo iniciar el proxy PNSR en el puerto ${port}: ${error.message}`);
  if (error.code === 'EADDRINUSE') {
    console.error('Ya hay un proceso ocupando el puerto. Comprueba PNSR_PROXY_PORT.');
  }
  process.exitCode = 1;
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Proxy PNSR local activo en http://127.0.0.1:${port}/api/pnsr`);
});
