# Aplicativo Visor Geográfico del Programa Nacional de Vivienda Rural (PNVR)

Aplicación frontend desarrollada con **Angular 20**.

---

## 🚀 Tecnologías

- Angular 20.0.0
- TypeScript
- RxJS
- Angular CLI
- HTML5 / TAILWIND
- Node.js ≥ 20

---

## 📦 Requisitos previos

- Node.js 20 o superior
- npm 9+ o yarn
- Angular CLI

```bash
npm install -g @angular/cli
```

---



## 🔐 Configuración de entornos

Los entornos se configuran en:

```
src/environments/
```

### Ambientes disponibles

| Archivo | Ambiente | Servicios cartográficos |
|---|---|---|
| `environment.ts` | **Desarrollo** | ArcGIS REST, GeoServer WMS y mapas base |
| `environment.qa.ts` | **QA** | ArcGIS REST, GeoServer WMS y mapas base |
| `environment.prod.ts` | **Producción** | ArcGIS REST, GeoServer WMS y mapas base |

Los tres archivos se generan con la fábrica `crearEnvironment()` de
`src/environments/environment.model.ts`, que centraliza la configuración por
ambiente. Las URLs de ArcGIS REST, ArcGIS WMS y GeoServer WMS están centralizadas
en `src/app/config/cartographic-services.config.ts`; las capas WMS se construyen
con `WmsLayerService` y se registran en el control desde
`controlCapasConfig.ts`. La capa GeoPerú «Regiones naturales» se encuentra en
su propia sección y está apagada al inicio.
El panel de capas incorpora el servicio COEN FEN 2027 de CENEPRED respetando su
jerarquía publicada: FEN 2027, grupos temáticos y subcapas individuales.
Los límites políticos visibles en el mapa se sirven desde GeoServer WMS:
departamentos, provincias y distritos. ArcGIS REST se conserva para cargar los
catálogos y consultar geometrías usados por los filtros y las búsquedas
administrativas.
La cartografía IDEP de Perú 1:100 000 y 1:500 000 se organiza por escala, con
cada subcapa WMS independiente, apagada al inicio y controlable desde el panel.
También incluye las ortofotos publicadas por IDEP en `IMAGENES`, agrupadas en el
árbol `ORTOFOTOS`.
### Publicación de prueba en Netlify

El proyecto incluye `netlify.toml` y `public/_redirects`. Para desplegarlo:

1. Importa el repositorio en Netlify y deja que detecte `netlify.toml`.
2. `npm run build:netlify` genera un build optimizado con la configuración de
   QA; Netlify publica `dist/visor_pnsr/browser`.
3. Las rutas de Angular se sirven mediante el fallback SPA de `_redirects`, y


### Comandos por ambiente

#### 🧑💻 Desarrollo

```bash
# Levantar Angular + proxy local PNSR (http://localhost:4200)
npm start

# Build de desarrollo (sin optimizar y con sourcemaps) → dist/visor_pnsr/browser
ng build --configuration development

# Build de desarrollo en modo watch (recompila automáticamente al guardar)
npm run watch
```

#### 🏭 Producción

```bash
# Build de producción (optimizado, con hashing y environment.prod.ts)
npm run build:prod          # equivale a: ng build -c production

# Atajo: 'npm run build' TAMBIÉN compila producción, porque el
# defaultConfiguration del target build es "production" (ver angular.json)
npm run build               # equivale a: ng build -c production
```

> ⚠️ **Ojo:** `npm run build` **no** compila para desarrollo: por defecto usa la
> configuración `production` (`defaultConfiguration: "production"` en
> `angular.json`). Para un build de desarrollo usa `ng build --configuration
> development` o `npm run watch`.

#### 🔍 QA (referencia)

```bash
npm run start:qa            # servir la configuración QA localmente
npm run build:qa            # compilar para QA (equivale a: ng build -c qa)
```

**Salida del build:** `dist/visor_pnsr/browser/` (contiene el `index.html` y los
`.js`/`.css` con hash de contenido, listos para publicar en Nginx).

La selección del ambiente se hace mediante `fileReplacements` en
`angular.json`: la configuración `qa` sustituye `environment.ts` por
`environment.qa.ts` y la configuración `production` por `environment.prod.ts`,
de modo que el bundle final solo contiene las URLs del ambiente elegido.

---

## Integración de proyectos PNSR

El geovisor incluye una capa OpenLayers con clustering, filtros, popup y detalle de
proyectos consumiendo `tipo=1` de `/pnsr/monitoreo`.

El panel **Proyectos PNSR** solicita el usuario y la contraseña antes de iniciar
sesión. Los envía al proxy del mismo origen, que realiza `POST /auth/login`.
El proyecto incluye un proxy serverless para Netlify en
`netlify/functions/pnsr-api.js`. La URL SSP predeterminada es
`https://monitoreo.vivienda.gob.pe/api/v1`; solo configura
`PNSR_API_BASE_URL` como variable privada si necesitas sobrescribirla.
Las credenciales de respaldo, si se usan, deben ser secretos del entorno de
ejecución y nunca variables públicas `VITE_*`/Angular:

```text
PNSR_API_BASE_URL=https://monitoreo.vivienda.gob.pe/api/v1
PNSR_USUARIO=usuario_api
PNSR_CLAVE=clave_api
```

Las credenciales ingresadas se usan solo en memoria para autenticar y renovar el
token; se eliminan al cerrar sesión y no se guardan en localStorage ni sessionStorage.
El proxy usa `PNSR_USUARIO` y `PNSR_CLAVE` del entorno como respaldo. En local,
puedes definirlas en `.env`; en Netlify, añádelas como variables privadas del sitio.
No las incluyas en el código fuente ni en variables públicas de Angular.

Las rutas upstream configuradas son `POST /auth/login` y
`GET /pnsr/monitoreo?tipo=1&pageNumber=1&pageSize=500`.

El frontend usa `environment.pnsrApiUrl`, cuyo valor por defecto es `/api/pnsr`.
`public/_redirects` dirige esa ruta al proxy serverless. El proxy mantiene el token
en memoria, renueva antes de menos de un minuto de expiración y reintenta una vez
cuando recibe 401.

Para desarrollo local, `npm start` sirve la aplicación y el proxy en
`localhost:4200`; Angular corre internamente en el puerto 4300. El servidor local
reutiliza la Function de Netlify y lee `.env`.
El archivo `.env` ya trae la URL base SSP; añade `PNSR_USUARIO` y `PNSR_CLAVE`
localmente (está excluido de Git). No uses `ng serve` directamente al probar esta
función: sirve solo el frontend y deja `/api/pnsr/*` sin backend. Si el puerto 4200
ya está ocupado, detén el `ng serve` anterior o establece `PNSR_DEV_PORT`.

Si tu entorno ejecuta `ng serve` por su cuenta en otro puerto, inicia además
`npm run start:pnsr-proxy`. El `proxyConfig` de Angular reenvía `/api/pnsr/*` al
servicio local de puerto 4201. Verifica primero `http://localhost:4201/api/pnsr/health`;
debe devolver JSON y señalar `configured.apiBaseUrl: true`.

Después del despliegue puede verificarse la configuración sin exponer credenciales:

```text
GET /api/pnsr/health
```
Debe devolver `configured.apiBaseUrl: true`; `configured.apiBaseUrlSource` indica
si la URL predeterminada (`default`) o la sobrescritura (`environment`) está en uso.
`configured.credentials` solo será `true` si se definió el respaldo privado de
credenciales; si no, ingresa las credenciales en el panel.
Si la petición de
proyectos devuelve 404, compruebe primero este endpoint y que `PNSR_API_BASE_URL`
sea la raíz de la API SSP (sin `/auth/login` ni `/pnsr/monitoreo`).

La capa se activa desde el panel lateral **Proyectos PNSR**. Para instalar
dependencias y validar:

```bash
npm install
npm start
npm test -- --run
npm run build
```

Prueba UTM incluida: proyecto `26603`, Este `638141`, Norte `8505245`, zona `18`,
devuelve aproximadamente longitud `-73.723519` y latitud `-13.517771` (EPSG:4326).

## 📏 Estándares y buenas prácticas

- Arquitectura modular
- Lazy loading para módulos
- Tipado estricto habilitado
- ESLint configurado
- Angular Style Guide
- Separación clara de responsabilidades

---

## 🔀 Flujo de trabajo Git

- Rama principal: `main`
- Desarrollo y Producción: `main`
- Features: `feature/hu*`
- Fixes: `hotfix/*`


---

## 📦 Diagrama de componentes:

```mermaid
graph TB
  %% =========================
  %% COMPONENTES
  %% =========================
  subgraph "Cliente Web"
    FRONT[Geovisor-PNVR]
  end 

  subgraph "Auth"
    AUTH[AUTH]
  end

  subgraph "Mapa"
    MAPA[MAPA]
  end

  subgraph "Servicios cartográficos"
    ARCGIS[ArcGIS REST]
    GEOSERVER[GeoServer WMS]
  end

  subgraph "Interoperatibilidad"
    INTER[Servicios interoperables]
  end

  subgraph "Capa de Servicios (APIs)"
    SEGURIDAD[Seguridad]
  end  

  %% =========================
  %% RELACIONES
  %% =========================
  FRONT --> AUTH
  FRONT --> MAPA
  AUTH --> SEGURIDAD
  MAPA --> ARCGIS
  MAPA --> GEOSERVER
  MAPA --> INTER

  %% =========================
  %% ESTILOS
  %% =========================
  classDef front fill:#df1021,stroke:#a00b17,stroke-width:2px,color:#fff;
  classDef service fill:#eaf6fd,stroke:#48ade5,stroke-width:1px,color:#164c70;
  classDef db fill:#fefce8,stroke:#eab308,stroke-width:1px,color:#854d0e;
  classDef external fill:#fafafa,stroke:#a1a1aa,stroke-width:1px,color:#3f3f46;

  class FRONT front;
  class AUTH,MAPA,ARCGIS,GEOSERVER,SEGURIDAD service;
  class INTER external;
  class DB1 db;
  class DB2 db;
```
---

## 🌍 Links de las publicaciones:

[Local](http://localhost:4200/)

Producción: URL institucional configurada para el PNVR. Las capas del mapa se
consumen desde ArcGIS REST, GeoServer WMS y los servicios de mapas base.
