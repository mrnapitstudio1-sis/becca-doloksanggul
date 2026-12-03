const CACHE_NAME = "becca-doloksanggul-v3-multiarmada";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./pelanggan.html",
  "./driver.html",
  "./admin.html",
  "./riwayat.html",
  "./js/api.js",
  "./manifest.json",
  "./tentang.html",
  "./icon.png"
];

// 1. INSTALL: Simpan aset inti & langsung aktifkan Service Worker baru
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

// 2. ACTIVATE: Hapus seluruh cache versi lama
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 3. FETCH: Network-First untuk halaman/skrip, bypass untuk API & peta
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Jangan pernah cache API Google Apps Script, Drive, Geocoding, atau Tile Peta
  if (
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("script.googleusercontent.com") ||
    url.hostname.includes("drive.google.com") ||
    url.hostname.includes("openstreetmap.org") ||
    url.hostname.includes("project-osrm.org")
  ) {
    return;
  }

  // Untuk navigasi HTML & file lokal: utamakan jaringan (Network-First)
  if (req.mode === "navigate" || url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => {
          return caches.match(req).then((cachedRes) => {
            if (cachedRes) return cachedRes;
            if (req.mode === "navigate") return caches.match("./index.html");
          });
        })
    );
  }
});

// 4. MESSAGE: Dukungan pembaruan instan dari halaman klien
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
