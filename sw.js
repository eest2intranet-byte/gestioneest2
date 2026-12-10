const CACHE_NAME = 'eest2-supabase-v56';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './catalogo_materias.js',
  './core.js',
  './auth_roles.js',
  './cursos_horarios.js',
  './supabase-api.js',
  './asistencia.js',
  './calificaciones.js',
  './alumno_familias.js',
  './actas.js',
  './parte.js',
  './ayuda.js',
  './personal_home.js',
  './registro_mensual.js',
  './manifest.json',
  './logo.png'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((resp) => (resp && resp.ok ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : null))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.includes('supabase.co') || req.url.includes('script.google.com') || req.url.includes('accounts.google.com')) {
    return;
  }

  const esMismoOrigen = req.url.startsWith(self.location.origin);
  if (esMismoOrigen) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((resp) => {
          if (resp && resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copia)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  e.respondWith(fetch(req).catch(() => caches.match(req)));
});
