/**
 * Konfigurasi Utama, API Key & Manajemen Sesi Anti-Loop
 * Aplikasi Becca Doloksanggul - Kabupaten Humbang Hasundutan
 */

const BECCA_CONFIG = {
  // 1. Ganti dengan URL Deployment Web App Google Apps Script (/exec) milik Anda
  API_URL: "https://script.google.com/macros/s/AKfycbzAuHTnEl7DhMKTFzHlsiSein17Mato-vwGUYAr2NMk7q85dNN84gaBQZ31QDjA6tnm/exec",

  // 2. Ganti dengan nilai API_KEY yang sama persis seperti di dalam Code.gs
  API_KEY: "BECCA_DOLOKSANGGUL_2026",

  // Koordinat Pusat Kota Doloksanggul, Humbang Hasundutan
  CENTER_LAT: 2.2638,
  CENTER_LNG: 98.7486,

  // Nilai default tarif sebelum dimuat dari server
  TARIF_DASAR: 5000,
  TARIF_PER_KM: 3000,
  BIAYA_FLAT_TRIP: 150,

  // Batas waktu permintaan jaringan (20 detik)
  REQUEST_TIMEOUT_MS: 20000
};

/**
 * Membangun URL relatif yang aman untuk GitHub Pages maupun hosting sub-folder
 */
function buildSafeAppUrl(fileNameWithQuery) {
  const cleanTarget = String(fileNameWithQuery || "index.html").replace(/^\/+/, "");
  return new URL("./" + cleanTarget, window.location.href).href;
}

/**
 * Menyamakan struktur data pengguna agar tidak ditolak oleh halaman tujuan
 */
function normalizeBeccaUser(rawUser) {
  if (!rawUser || typeof rawUser !== "object") return null;

  const userId = String(rawUser.userId || rawUser.id || rawUser.user_id || "").trim();
  const role = String(rawUser.role || "").trim().toUpperCase();

  if (!userId || !role) return null;

  const normalized = {
    ...rawUser,
    userId: userId,
    role: role,
    nama: String(rawUser.nama || rawUser.name || "Pengguna Becca").trim(),
    noHp: String(rawUser.noHp || rawUser.no_hp || rawUser.hp || "").trim()
  };

  if (role === "DRIVER") {
    normalized.driverId = String(
      rawUser.driverId || rawUser.driver_id || rawUser.idDriver || userId
    ).trim();
  }

  return normalized;
}

/**
 * Pengaman Anti-Loop: membatasi maksimal 2 kali pengalihan dalam 5 detik
 */
function checkAndTrackRedirectLoop() {
  try {
    const now = Date.now();
    const lastTime = Number(sessionStorage.getItem("becca_last_redirect") || 0);
    let count = Number(sessionStorage.getItem("becca_redirect_count") || 0);

    if (now - lastTime < 5000) {
      count += 1;
    } else {
      count = 1;
    }

    sessionStorage.setItem("becca_last_redirect", String(now));
    sessionStorage.setItem("becca_redirect_count", String(count));

    return count <= 2;
  } catch (e) {
    return true;
  }
}

const BeccaSession = {
  KEY: "becca_user",

  getUser() {
    try {
      const raw = localStorage.getItem(this.KEY) || sessionStorage.getItem(this.KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return normalizeBeccaUser(parsed);
    } catch (e) {
      this.clear();
      return null;
    }
  },

  saveUser(userObj) {
    const normalized = normalizeBeccaUser(userObj);
    if (!normalized) return null;

    try {
      const jsonStr = JSON.stringify(normalized);
      localStorage.setItem(this.KEY, jsonStr);
      sessionStorage.setItem(this.KEY, jsonStr);
      sessionStorage.removeItem("becca_redirect_count");
      sessionStorage.removeItem("becca_last_redirect");
    } catch (e) {}

    return normalized;
  },

  clear() {
    try {
      localStorage.removeItem(this.KEY);
      sessionStorage.removeItem(this.KEY);
      sessionStorage.removeItem("becca_redirect_count");
      sessionStorage.removeItem("becca_last_redirect");
    } catch (e) {}
  },

  getTargetPageByRole(role) {
    const r = String(role || "").trim().toUpperCase();
    if (r === "DRIVER") return "driver.html";
    if (r === "ADMIN") return "admin.html";
    return "pelanggan.html";
  },

  requireRole(expectedRole) {
    const user = this.getUser();
    const targetRole = String(expectedRole || "").trim().toUpperCase();

    if (!user) {
      this.clear();
      if (checkAndTrackRedirectLoop()) {
        window.location.replace(buildSafeAppUrl("index.html?reset=1"));
      }
      return null;
    }

    if (targetRole && user.role !== targetRole) {
      if (checkAndTrackRedirectLoop()) {
        const correctPage = this.getTargetPageByRole(user.role);
        window.location.replace(buildSafeAppUrl(correctPage));
      } else {
        this.clear();
        window.location.replace(buildSafeAppUrl("index.html?reset=1"));
      }
      return null;
    }

    try {
      sessionStorage.removeItem("becca_redirect_count");
      sessionStorage.removeItem("becca_last_redirect");
    } catch (e) {}

    return user;
  },

  logout() {
    this.clear();
    window.location.replace(buildSafeAppUrl("index.html?logout=1"));
  }
};

/**
 * Penghubung standar ke backend Google Apps Script (GAS) dengan API Key
 */
async function callBeccaApi(action, payload = {}) {
  if (!BECCA_CONFIG.API_URL || BECCA_CONFIG.API_URL.includes("PASTE_URL")) {
    return {
      success: false,
      message: "Konfigurasi API_URL di js/api.js belum diisi dengan URL Web App GAS.",
      data: null
    };
  }

  if (!BECCA_CONFIG.API_KEY || BECCA_CONFIG.API_KEY.includes("PASTE_API_KEY")) {
    return {
      success: false,
      message: "Konfigurasi API_KEY di js/api.js belum diisi sesuai Code.gs.",
      data: null
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), BECCA_CONFIG.REQUEST_TIMEOUT_MS);

  try {
    const url = new URL(BECCA_CONFIG.API_URL);
    url.searchParams.set("action", action);
    url.searchParams.set("apiKey", BECCA_CONFIG.API_KEY);

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify({
        action: action,
        apiKey: BECCA_CONFIG.API_KEY,
        key: BECCA_CONFIG.API_KEY,
        ...payload
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const rawText = await response.text();
    let result;
    try {
      result = JSON.parse(rawText);
    } catch (parseErr) {
      return {
        success: false,
        message: "Respon server tidak valid. Pastikan URL Web App GAS berakhiran /exec.",
        data: null
      };
    }

    return {
      success: Boolean(result.success),
      message: result.message || (result.success ? "Berhasil" : "Permintaan gagal"),
      data: result.data !== undefined ? result.data : null
    };
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err && err.name === "AbortError";
    return {
      success: false,
      message: isTimeout
        ? "Koneksi ke server melebihi batas waktu. Periksa jaringan internet Anda."
        : "Gagal terhubung ke server Becca Doloksanggul.",
      data: null
    };
  }
}

/**
 * Format angka ke mata uang Rupiah (contoh: Rp 10.000)
 */
function formatRupiah(angka) {
  const nilai = Math.round(Number(angka) || 0);
  return "Rp " + nilai.toLocaleString("id-ID");
}

/**
 * Menghitung jarak garis lurus antar dua titik GPS dalam kilometer (Haversine)
 */
function hitungJarakKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  const dLon = ((Number(lon2) - Number(lon1)) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((Number(lat1) * Math.PI) / 180) *
      Math.cos((Number(lat2) * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Menghitung estimasi ongkos becak berdasarkan jarak tempuh
 */
function hitungTarifBecak(jarakKm, tarifDasar = BECCA_CONFIG.TARIF_DASAR, tarifPerKm = BECCA_CONFIG.TARIF_PER_KM) {
  const jarak = Math.max(0, Number(jarakKm) || 0);
  if (jarak <= 1) return Number(tarifDasar);
  const tambahanKm = Math.ceil(jarak - 1);
  return Number(tarifDasar) + tambahanKm * Number(tarifPerKm);
}

// ============================================================================
// MODAL KONFIRMASI LOGOUT TERPUSAT (BERLAKU UNTUK PELANGGAN, DRIVER & ADMIN)
// ============================================================================

async function prosesEksekusiLogout(redirectUrl = "./index.html") {
  let userObj = null;
  try {
    const rawUser = localStorage.getItem("becca_user");
    if (rawUser) userObj = JSON.parse(rawUser);
  } catch (e) {}

  const peran = String(userObj?.role || userObj?.peran || "").toUpperCase();

  // Jalankan proses pra-logout (ubah status driver ke OFFLINE) dengan batas waktu maks 3 detik
  // agar pengguna tetap bisa keluar meskipun sinyal internet sedang terputus total
  if (peran === "DRIVER" || typeof window.beccaBeforeLogoutHook === "function") {
    const tugasPraLogout = (async () => {
      try {
        if (typeof window.beccaBeforeLogoutHook === "function") {
          await window.beccaBeforeLogoutHook(userObj);
        } else if (userObj && typeof callBeccaApi === "function") {
          const driverId = userObj.driverId || userObj.userId || userObj.id || "";
          if (driverId) {
            await callBeccaApi("update_driver_status", {
              driverId: driverId,
              status: "OFFLINE",
              statusOnline: false
            });
          }
        }
      } catch (err) {}
    })();

    const batasWaktu = new Promise((resolve) => setTimeout(resolve, 3000));
    await Promise.race([tugasPraLogout, batasWaktu]);
  }

  // Hapus seluruh data sesi lokal
  localStorage.removeItem("becca_user");
  sessionStorage.clear();

  // Gunakan replace() agar tombol Back Android tidak kembali ke halaman sebelum logout
  window.location.replace(redirectUrl);
}


function konfirmasiLogout(redirectUrl = "./index.html") {
  let namaUser = "";
  let peranUser = "";
  try {
    const rawUser = localStorage.getItem("becca_user");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      namaUser = u.nama || "";
      peranUser = String(u.role || u.peran || "").toUpperCase();
    }
  } catch (e) {}

  let modal = document.getElementById("modalKonfirmasiLogoutBecca");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modalKonfirmasiLogoutBecca";
    modal.className =
      "hidden fixed inset-0 z-[9999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4";
    modal.innerHTML = `
      <div class="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-zinc-200">
        <!-- Strip Aksen Gorgor Batak -->
        <div class="h-1.5 w-full flex">
          <div class="w-1/3 bg-[#B91C1C]"></div>
          <div class="w-1/3 bg-[#18181B]"></div>
          <div class="w-1/3 bg-[#14532D]"></div>
        </div>

        <div class="p-5 text-center space-y-3">
          <div class="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-[#B91C1C] flex items-center justify-center mx-auto text-xl font-extrabold">
            🚪
          </div>

          <div class="space-y-1">
            <h3 class="text-base font-extrabold text-zinc-900">Konfirmasi Keluar Akun</h3>
            <p id="txtPesanLogoutBecca" class="text-xs text-zinc-600 leading-relaxed"></p>
          </div>

          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <button type="button" id="btnBatalLogoutBecca"
                    class="py-3 px-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 active:scale-95 text-zinc-800 text-xs font-extrabold transition">
              Batal
            </button>
            <button type="button" id="btnYaLogoutBecca"
                    class="py-3 px-3 rounded-2xl bg-[#B91C1C] hover:bg-red-800 active:scale-95 text-white text-xs font-extrabold shadow-md transition">
              Ya, Keluar
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      const btnYa = document.getElementById("btnYaLogoutBecca");
      if (e.target === modal && !btnYa?.disabled) {
        modal.classList.add("hidden");
      }
    });
  }

  const pesanEl = document.getElementById("txtPesanLogoutBecca");
  const sapaan = namaUser ? ` dari akun <b>${namaUser}</b>` : "";
  const catatanDriver =
    peranUser === "DRIVER"
      ? "<br><span class='text-[11px] text-amber-700 font-semibold'>Status armada Anda otomatis diubah ke OFFLINE sebelum keluar.</span>"
      : "";

  pesanEl.innerHTML = `Apakah Anda yakin ingin keluar${sapaan}? Anda perlu masuk kembali menggunakan Nomor HP dan Kata Sandi.${catatanDriver}`;

  const btnBatal = document.getElementById("btnBatalLogoutBecca");
  const btnYa = document.getElementById("btnYaLogoutBecca");

  // Reset state tombol setiap kali modal dibuka
  btnBatal.disabled = false;
  btnYa.disabled = false;
  btnYa.textContent = "Ya, Keluar";

  btnBatal.onclick = () => {
    modal.classList.add("hidden");
  };

  btnYa.onclick = async () => {
    btnBatal.disabled = true;
    btnYa.disabled = true;
    btnYa.textContent = peranUser === "DRIVER" ? "Mengubah ke OFFLINE..." : "Keluar...";
    await prosesEksekusiLogout(redirectUrl);
  };

  modal.classList.remove("hidden");
}

document.addEventListener("DOMContentLoaded", () => {
  const tombolLogout = document.querySelectorAll(
    "#btnLogout, #btnLogoutDriver, #btnLogoutPelanggan, #btnLogoutAdmin, [data-logout]"
  );
  tombolLogout.forEach((btn) => {
    btn.removeAttribute("onclick");
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      konfirmasiLogout("./index.html");
    });
  });
});

  // Susun pesan konfirmasi sesuai peran pengguna
  const pesanEl = document.getElementById("txtPesanLogoutBecca");
  const sapaan = namaUser ? ` dari akun <b>${namaUser}</b>` : "";
  const catatanDriver =
    peranUser === "DRIVER"
      ? "<br><span class='text-[11px] text-amber-700 font-semibold'>Anda tidak akan menerima pesanan masuk selama keluar dari akun.</span>"
      : "";

  pesanEl.innerHTML = `Apakah Anda yakin ingin keluar${sapaan}? Anda perlu masuk kembali menggunakan Nomor HP dan Kata Sandi.${catatanDriver}`;

  // Pasang aksi tombol Batal & Ya, Keluar
  const btnBatal = document.getElementById("btnBatalLogoutBecca");
  const btnYa = document.getElementById("btnYaLogoutBecca");

  btnBatal.onclick = () => {
    modal.classList.add("hidden");
  };

  btnYa.onclick = () => {
    btnYa.disabled = true;
    btnYa.textContent = "Keluar...";
    prosesEksekusiLogout(redirectUrl);
  };

  modal.classList.remove("hidden");
}

// Otomatis tangkap tombol dengan id="btnLogout" atau atribut data-logout di halaman mana pun
document.addEventListener("DOMContentLoaded", () => {
  const tombolLogout = document.querySelectorAll(
    "#btnLogout, #btnLogoutDriver, #btnLogoutPelanggan, #btnLogoutAdmin, [data-logout]"
  );
  tombolLogout.forEach((btn) => {
    btn.removeAttribute("onclick");
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      konfirmasiLogout("./index.html");
    });
  });
});

