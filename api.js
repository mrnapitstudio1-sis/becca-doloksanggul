const BECCA_CONFIG = {
  GAS_URL: "https://script.google.com/macros/s/AKfycbzAuHTnEl7DhMKTFzHlsiSein17Mato-vwGUYAr2NMk7q85dNN84gaBQZ31QDjA6tnm/exec",
  API_KEY: "BECCA_DOLOKSANGGUL_2026",
  CENTER_LAT: 2.2564,
  CENTER_LNG: 98.7483
};

// ============================================================================
// 1. KOMUNIKASI API KE GOOGLE APPS SCRIPT (BEBAS CORS PREFLIGHT)
// ============================================================================
async function callBeccaApi(action, payload = {}) {
  const bodyData = {
    apiKey: BECCA_CONFIG.API_KEY,
    action: action,
    ...payload
  };

  try {
    const response = await fetch(BECCA_CONFIG.GAS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(bodyData)
    });

    if (!response.ok) {
      throw new Error("HTTP Error: " + response.status);
    }
    return await response.json();
  } catch (err) {
    console.error("API Error [" + action + "]:", err);
    return {
      success: false,
      message: "Gagal terhubung ke server: " + err.message,
      data: null
    };
  }
}

// ============================================================================
// 2. MANAJEMEN SESI LOGIN (LOCALSTORAGE)
// ============================================================================
const BeccaSession = {
  save(userData) {
    localStorage.setItem("becca_session", JSON.stringify(userData));
  },
  get() {
    const raw = localStorage.getItem("becca_session");
    return raw ? JSON.parse(raw) : null;
  },
  requireRole(expectedRole) {
    const user = this.get();
    if (!user || !user.userId) {
      window.location.href = "index.html";
      return null;
    }
    if (expectedRole && user.role !== expectedRole) {
      this.redirectByRole(user.role);
      return null;
    }
    return user;
  },
  redirectByRole(role) {
    if (role === "ADMIN") window.location.href = "admin.html";
    else if (role === "DRIVER") window.location.href = "driver.html";
    else window.location.href = "pelanggan.html";
  },
  logout() {
    localStorage.removeItem("becca_session");
    window.location.href = "index.html";
  }
};

// ============================================================================
// 3. HELPER KOMPRESI FOTO KTP & UNIT BECAK SEBELUM UPLOAD KE GOOGLE DRIVE
// ============================================================================
function compressImageToBase64(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatRupiah(angka) {
  return "Rp " + Number(angka || 0).toLocaleString("id-ID");
}