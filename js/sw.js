// Naikkan angka versi ini setiap kali Anda mengunggah pembaruan file ke server
const CACHE_NAME = "becca-doloksanggul-v2.001";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./driver.html",
  "./pelanggan.html",
  "./admin.html",
  "./riwayat.html",
  "./js/api.js",
  "./manifest.json",
  "./icon.png"
];

// 1. Install & langsung aktifkan SW baru tanpa menunggu tab ditutup
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
});

// 2. Hapus cache versi lama & langsung ambil alih kontrol semua halaman terbuka
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// 3. Strategi Fetch
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Jangan pernah cache request ke Google Apps Script atau OSRM Routing
  if (url.hostname.includes("script.google.com") || url.hostname.includes("project-osrm.org")) {
    return;
  }

  // Untuk file HTML & JS lokal: Utamakan jaringan (Network-First), fallback ke cache saat offline
  const isAppShell =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js");

  if (isAppShell && url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return networkRes;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Untuk ikon/gambar statis: Cache-First agar hemat kuota
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
