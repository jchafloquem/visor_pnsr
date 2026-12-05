const DEFAULT_PNSR_API_BASE_URL = 'http://192.168.74.19/api/v1';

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
          },
        },
        errors: [],
      });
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

    const response = await fetch(upstreamUrl.toString(), { method: 'GET' });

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
          `La API upstream respondió 404 para ${expectedPath}. Verifique que PNSR_API_BASE_URL sea la raíz correcta de la API PNSR y que exista la ruta /pnsr/monitoreo.${upstreamMessage ? ` Detalle: ${upstreamMessage}` : ''}`,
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
