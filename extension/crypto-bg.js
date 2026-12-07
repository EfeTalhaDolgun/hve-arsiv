// hve-envelope v1 şifreleme işlemleri (arka planda çalışır).
// Neden arka planda? Firefox'ta content script içindeki crypto.subtle sayfanın nesnelerini döndürür
// ve Xray korumaları yüzünden "Permission denied to access property constructor" hatası verir.
// Anahtarlar hiç content script'e geçmez; content script sadece base64 metin alıp verir.
(() => {
  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const ECDH = { name: "ECDH", namedCurve: "P-256" };
  const INFO = enc.encode("hve-envelope v1");
  const IV_LEN = 12;

  const b64u = (bytes) => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const unb64u = (str) => {
    const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  };

  const pending = new Map();  // sid -> ECDH özel anahtarı (anahtar değişimi sürerken)
  const sessions = new Map(); // sid -> AES-GCM anahtarı

  async function begin() {
    const pair = await subtle.generateKey(ECDH, false, ["deriveBits"]);
    const sid = crypto.randomUUID();
    pending.set(sid, pair.privateKey);
    const pub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    return { sid, publicKey: b64u(pub) };
  }

  async function finish({ sid, publicKey, salt }) {
    const priv = pending.get(sid);
    if (!priv) throw new Error("Anahtar değişimi bulunamadı");
    pending.delete(sid);
    const serverPub = await subtle.importKey("raw", unb64u(publicKey), ECDH, false, []);
    const shared = await subtle.deriveBits({ name: "ECDH", public: serverPub }, priv, 256);
    const ikm = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
    const key = await subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: unb64u(salt), info: INFO },
      ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    sessions.set(sid, key);
    return { ok: true };
  }

  function keyOf(sid) {
    const key = sessions.get(sid);
    if (!key) throw new Error("NO_SESSION"); // Chrome service worker yeniden başladıysa
    return key;
  }

  async function seal({ sid, payload }) {
    const key = keyOf(sid);
    const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
    const ct = await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode("seal") },
      key, enc.encode(payload));
    const out = new Uint8Array(IV_LEN + ct.byteLength);
    out.set(iv);
    out.set(new Uint8Array(ct), IV_LEN);
    return { seal: b64u(out) };
  }

  async function open({ sid, nonce, body }) {
    const key = keyOf(sid);
    const data = unb64u(body);
    if (data.length <= IV_LEN) throw new Error("Envelope too short");
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: data.subarray(0, IV_LEN), additionalData: enc.encode(`response:${nonce}`) },
      key, data.subarray(IV_LEN));
    return { text: dec.decode(pt) };
  }

  globalThis.HveCrypto = { begin, finish, seal, open, b64u, unb64u };
})();
