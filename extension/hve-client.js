// Hackviser Enterprise "hve-envelope v1" istemcisi.
// Akış: ECDH P-256 anahtar değişimi -> HKDF-SHA256 -> AES-256-GCM.
// Her istek x-hve-key + x-hve-seal header'ı ile mühürlenir, cevap aynı anahtarla çözülür.
// İstekler sayfadan (oturum çerezleriyle) gider; şifreleme arka planda yapılır (bkz. crypto-bg.js).
(() => {
  const api = globalThis.browser ?? globalThis.chrome;

  class HveError extends Error {
    constructor(status, message) { super(message); this.status = status; this.name = "HveError"; }
  }

  // Arka plandaki HveCrypto'yu çağırır. Testlerde doğrudan globalThis.HveCrypto kullanılabilir.
  async function bg(op, args = {}) {
    if (globalThis.HveCrypto) return globalThis.HveCrypto[op](args);
    const res = await api.runtime.sendMessage({ type: "hve-crypto", op, args });
    if (!res) throw new Error("Arka plan cevap vermedi");
    if (res.error) throw new Error(res.error);
    return res.result;
  }

  // fetch yerine XMLHttpRequest: Firefox'ta content script'ten sayfaya ait bir Promise'i await etmek
  // "Permission denied to access property constructor" hatası veriyor. XHR olay tabanlı olduğu için
  // hiçbir sayfa Promise'i await edilmez; cevabı kendi Promise'imizle sarıyoruz.
  // Testlerde (Node) XMLHttpRequest olmadığı için fetch kullanılır.
  function pageFetch(path, init = {}) {
    const url = new URL(path, location.origin).href;
    if (typeof XMLHttpRequest !== "function") return fetch(url, init);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(init.method ?? "GET", url, true);
      xhr.withCredentials = true;
      xhr.responseType = "arraybuffer";
      for (const [k, v] of Object.entries(init.headers ?? {})) xhr.setRequestHeader(k, v);
      xhr.onerror = () => reject(new Error(`Ağ hatası: ${path}`));
      xhr.ontimeout = () => reject(new Error(`Zaman aşımı: ${path}`));
      xhr.timeout = 60_000;
      xhr.onload = () => {
        // Cevabı hemen kendi dünyamıza kopyala (sayfaya ait nesne tutmayalım).
        const bytes = new Uint8Array(xhr.response ? new Uint8Array(xhr.response) : 0);
        const ctype = String(xhr.getResponseHeader("content-type") ?? "");
        const status = Number(xhr.status);
        const text = () => new TextDecoder().decode(bytes);
        resolve({
          status,
          ok: status >= 200 && status < 300,
          headers: { get: (name) => (name.toLowerCase() === "content-type" ? ctype : null) },
          arrayBuffer: async () => bytes.buffer,
          text: async () => text(),
          json: async () => JSON.parse(text()),
        });
      };
      xhr.send(init.body ?? null);
    });
  }

  // Hatanın hangi adımda çıktığını mesaja ekler.
  const step = async (name, fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof HveError || /^\[/.test(e?.message)) throw e;
      const err = new Error(`[${name}] ${e?.message ?? e}`);
      err.stack = e?.stack;
      throw err;
    }
  };

  const b64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const nonce = () => {
    const r = crypto.getRandomValues(new Uint8Array(16));
    return b64(r).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  let session = null; // Promise<{kind, id, sid, clockOffset}>

  async function handshake() {
    const { sid, publicKey } = await step("anahtar üret", () => bg("begin"));
    const res = await step("anahtar isteği", () => pageFetch("/api/transport/keys", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ publicKey }),
    }));
    if (res.status === 401) throw new HveError(401, "Oturum kapalı. Siteye giriş yap.");
    if (!res.ok) throw new HveError(res.status, `Anahtar değişimi başarısız (HTTP ${res.status})`);
    const kx = await step("anahtar cevabı", () => res.json());
    if (!kx.enabled) return { kind: "off" };
    await step("anahtar türet", () => bg("finish", { sid, publicKey: kx.publicKey, salt: kx.salt }));
    return { kind: "on", id: kx.id, sid, clockOffset: kx.now - Date.now() };
  }

  function getSession() {
    session ??= handshake().catch((e) => { session = null; throw e; });
    return session;
  }

  async function parse(res, s, n) {
    const ct = res.headers.get("content-type") ?? "";
    if (s && ct.startsWith("application/x-hve-envelope")) {
      const buf = await step("cevap oku", () => res.arrayBuffer());
      const { text } = await step("cevap çöz", () => bg("open", { sid: s.sid, nonce: n, body: b64(buf) }));
      return JSON.parse(text);
    }
    if (ct.includes("application/json")) return res.json();
    return res.text();
  }

  async function once(method, path) {
    const url = `/api${path}`;
    const s = await getSession();
    if (s.kind !== "on") {
      const res = await pageFetch(url, { method, credentials: "same-origin" });
      return { res, body: () => parse(res, null) };
    }
    const n = nonce();
    const u = new URL(url, location.origin);
    const payload = JSON.stringify({ m: method, u: u.pathname + u.search, t: Date.now() + s.clockOffset, n });
    const { seal } = await step("mühürle", () => bg("seal", { sid: s.sid, payload }));
    const res = await step(`istek ${path}`, () => pageFetch(url, {
      method,
      credentials: "same-origin",
      headers: { "x-hve-key": s.id, "x-hve-seal": seal },
    }));
    return { res, body: () => parse(res, s, n) };
  }

  // Sadece okuma (GET) istekleri: eklenti sitede hiçbir şeyi değiştirmez.
  async function get(path) {
    let r;
    try {
      r = await once("GET", path);
    } catch (e) {
      if (!/NO_SESSION/.test(e.message)) throw e;
      session = null; // arka plan yeniden başlamış, anahtarı yenile
      r = await once("GET", path);
    }
    if (r.res.status === 428) { session = null; r = await once("GET", path); } // mühür süresi doldu
    if (r.res.status === 401) session = null;
    const body = await r.body();
    if (!r.res.ok) throw new HveError(r.res.status, body?.error?.message ?? `HTTP ${r.res.status}`);
    return body;
  }

  // Şifresiz dosyalar (rehber PDF'i, görseller): normal GET, ham byte döner.
  async function bytes(path) {
    const res = await step(`dosya ${path}`, () => pageFetch(path, { method: "GET", credentials: "same-origin" }));
    if (!res.ok) throw new HveError(res.status, `Dosya alınamadı (HTTP ${res.status}): ${path}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  globalThis.HveClient = { get, bytes, HveError };
})();
