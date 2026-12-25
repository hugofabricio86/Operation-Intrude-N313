/* Foxhound — service worker: deixa o app usável offline (modo avião).
   Cache versionado; suba a versão (foxhound-v2, v3...) quando o app mudar. */
var CACHE = 'foxhound-v1';
var ASSETS = ['./', 'index.html', 'manifest.json', 'icon.svg'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Navegação: tenta a rede primeiro (página sempre atual com internet),
    // cai para o cache quando offline.
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put('./index.html', copy);
        });
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (res) {
          return res || caches.match('./index.html', { ignoreSearch: true });
        });
      })
    );
    return;
  }

  // Arquivos do app: responde do cache e atualiza em segundo plano.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () {
        return cached;
      });
      return cached || network;
    })
  );
});
