// ============================================================================
// SERVICE WORKER - BECCA DOLOKSANGGUL (v3.5)
// Mendukung Pre-cache 5 Halaman Utama + Proteksi Data Real-Time API
// ============================================================================

const CACHE_VERSION = "becca-doloksanggul-v3.5";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Daftar seluruh halaman inti dan aset lokal yang wajib tersedia offline/cepat
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./tentang.html",
  "./pelanggan.html",
  "./terms.html",
  "./driver.html",
  "./admin.html",
  "./privacy.html",
  "./js/api.js",
  "./manifest.json",
  "./icon.png"
];

// Aset pihak ketiga (opsional saat pre-cache agar tidak menggagalkan instalasi)
const EXTERNAL_ASSETS = [
  "https://cdn.tailwindcss.com",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
];

// 1. INSTALL: Simpan seluruh halaman inti ke cache
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      // Cache aset lokal secara wajib
      await cache.addAll(CORE_ASSETS);

      // Cache aset CDN secara toleran (tidak gagal walau jaringan lambat)
      await Promise.allSettled(
        EXTERNAL_ASSETS.map((url) =>
          fetch(url, { mode: "no-cors" })
            .then((res) => cache.put(url, res))
            .catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// 2. ACTIVATE: Hapus seluruh cache versi lama secara otomatis
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// 3. FETCH: Atur strategi berdasarkan jenis permintaan
self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Abaikan metode selain GET (semua callBeccaApi POST wajib langsung ke server)
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Jangan pernah cache endpoint Google Apps Script, geocoding, atau tile peta dinamis
  if (
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("script.googleusercontent.com") ||
    url.hostname.includes("nominatim.openstreetmap.org") ||
    url.hostname.includes("tile.openstreetmap.org") ||
    url.hostname.includes("arcgisonline.com")
  ) {
    return;
  }

  // Strategi A: NETWORK-FIRST untuk halaman HTML & file JS lokal
  // Mengutamakan versi terbaru dari server, lalu fallback ke cache jika sinyal lemah
  const isHtmlOrLocalScript =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith("/js/api.js");

  if (isHtmlOrLocalScript) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await caches.match(req, { ignoreSearch: true });
          if (cached) return cached;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
    return;
  }

  // Strategi B: CACHE-FIRST untuk ikon, manifest, CSS, dan library CDN
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cachedRes) => {
      if (cachedRes) return cachedRes;

      return fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.status === 200 || networkRes.type === "opaque")) {
            const resClone = networkRes.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => new Response("", { status: 408 }));
    })
  );
});
