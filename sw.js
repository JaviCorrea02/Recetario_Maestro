// Guarda la aplicación en el dispositivo para que abra sin conexión.
// IMPORTANTE: al cambiar cualquier archivo de la app, sube VERSION o los
// dispositivos seguirán usando la copia anterior.
const VERSION = 'v3';
const CACHE = `recetario-${VERSION}`;
const ARCHIVOS = [
  './', 'config.js', 'manifest.webmanifest', 'css/estilos.css', 'fuentes/bricolage-grotesque.woff2',
  'iconos/icono.svg', 'iconos/icono-192.png',
  'js/app.js', 'js/almacen.js', 'js/sync.js', 'js/ui.js', 'js/ingredientes.js', 'js/ejemplos.js', 'js/productos.js',
  'js/vistas/recetas.js', 'js/vistas/menu.js', 'js/vistas/compra.js', 'js/vistas/nevera.js', 'js/vistas/ajustes.js',
];
const LOCAL = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('recetario-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Red primero, con la copia guardada si falla o tarda más de 2,5 s.
async function redPrimero(peticion) {
  const c = await caches.open(CACHE);
  const guardada = await c.match(peticion, { ignoreSearch: true });
  const red = fetch(peticion).then((r) => { if (r.ok) c.put(peticion, r.clone()); return r; });
  if (!guardada) return red;
  return Promise.race([red.catch(() => guardada), new Promise((ok) => setTimeout(ok, 2500, guardada))]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Solo los archivos propios de la app; los datos de Supabase nunca se guardan aquí.
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const ruta = url.href.slice(self.registration.scope.length).split(/[?#]/)[0];
  const propia = ruta === '' || ruta === 'index.html' || ARCHIVOS.includes(ruta);
  if (!propia) return;
  if (LOCAL || ruta === 'config.js') { e.respondWith(redPrimero(e.request)); return; }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return (await c.match(ruta === 'index.html' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});
