const DEFAULT_PNSR_API_BASE_URL = 'https://monitoreo.vivienda.gob.pe/api/v1';

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

function stripPrefix(path) {
  const marker = '/.netlify/functions/pnsr-api';
  if (path.startsWith(marker)) return path.slice(marker.length);
  const publicMarker = '/api/pnsr';
  if (path.startsWith(publicMarker)) return path.slice(publicMarker.length);
  return path;
}

async function login(baseUrl, credentials = {}) {
  const usuario = credentials.usuario || process.env.PNSR_USUARIO;
  const clave = credentials.clave || process.env.PNSR_CLAVE;
  if (!usuario || !clave) {
    const error = new Error('Configure PNSR_USUARIO y PNSR_CLAVE como variables de entorno seguras del proxy.');
    error.statusCode = 500;
    throw error;
  }

  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, clave }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success !== true || !body.data?.token) {
    const error = new Error(
      body?.errors?.[0] || body?.message || `Autenticación SSP fallida (HTTP ${response.status}).`,
    );
    error.statusCode = response.status || 502;
    throw error;
  }
  return body;
}

function readBody(event) {
  if (!event.body) return {};
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(rawBody);
  } catch {
    const error = new Error('El cuerpo de autenticación no contiene JSON válido.');
    error.statusCode = 400;
    throw error;
  }
}

exports.handler = async (event) => {
  const configuredBaseUrl = process.env.PNSR_API_BASE_URL?.trim();
  const baseUrl = (configuredBaseUrl || DEFAULT_PNSR_API_BASE_URL).replace(/\/+$/, '');
  try {
    const route = stripPrefix(event.path || '');
    if (event.httpMethod === 'GET' && route === '/health') {
      return json(200, {
        success: true,
        data: {
          configured: {
            apiBaseUrl: true,
            apiBaseUrlSource: configuredBaseUrl ? 'environment' : 'default',
            credentials: Boolean(process.env.PNSR_USUARIO && process.env.PNSR_CLAVE),
          },
          credentials: 'server-environment',
        },
        errors: [],
      });
    }
    if (event.httpMethod === 'POST' && route === '/auth/login') {
      return json(200, await login(baseUrl, readBody(event)));
    }

    if (event.httpMethod !== 'GET') {
      return json(405, { success: false, errors: ['Método no permitido.'] });
    }
    if (!route.startsWith('/pnsr/')) {
      return json(404, { success: false, errors: ['Ruta PNSR no encontrada.'] });
    }

    const upstreamUrl = new URL(`${baseUrl}${route.startsWith('/') ? route : `/${route}`}`);
    Object.entries(event.queryStringParameters || {}).forEach(([key, value]) => {
      if (value != null) upstreamUrl.searchParams.set(key, String(value));
    });

    const authorization = event.headers?.authorization || event.headers?.Authorization;
    if (!authorization) {
      return json(401, { success: false, data: [], errors: ['Falta el token Bearer SSP.'] });
    }

    const response = await fetch(upstreamUrl.toString(), {
      method: 'GET',
      headers: { Authorization: authorization },
    });

    const body = await response.json().catch(() => ({
      success: false,
      data: [],
      errors: [`Respuesta inválida de la API PNSR (HTTP ${response.status}).`],
    }));
    if (response.status === 404) {
      const expectedPath = `${upstreamUrl.origin}${upstreamUrl.pathname}`;
      const upstreamMessage = Array.isArray(body?.errors) ? body.errors[0] : null;
      return json(404, {
        success: false,
        data: [],
        errors: [
          `La API upstream respondió 404 para ${expectedPath}. Verifique que PNSR_API_BASE_URL sea la raíz correcta de SSP y que exista la ruta /pnsr/monitoreo.${upstreamMessage ? ` Detalle SSP: ${upstreamMessage}` : ''}`,
        ],
      });
    }
    return json(response.status, body);
  } catch (error) {
    return json(error.statusCode || 502, {
      success: false,
      data: [],
      errors: [error instanceof Error ? error.message : 'Error al comunicarse con la API PNSR.'],
    });
  }
};
