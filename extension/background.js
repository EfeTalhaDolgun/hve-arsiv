// İndirmeleri yapan arka plan betiği.
// Content script şunlardan birini gönderir:
//   text   -> metin dosyası
//   base64 -> ikili dosya (zip arşivi)
//   url    -> PDF adresi (tarayıcı kendi oturum çerezleriyle indirir)
// saveAs: true ise "Farklı kaydet" penceresi açılır, kullanıcı konumu kendisi seçer.
const api = globalThis.browser ?? globalThis.chrome;

// Firefox crypto-bg.js'i manifest'teki "scripts" listesinden yükler; Chrome service worker'da elle yüklenir.
if (!globalThis.HveCrypto && typeof importScripts === "function") importScripts("crypto-bg.js");

// Şifreleme istekleri (bkz. crypto-bg.js)
api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "hve-crypto") return;
  const fn = globalThis.HveCrypto?.[msg.op];
  if (typeof fn !== "function") {
    sendResponse({ error: `Bilinmeyen işlem: ${msg.op}` });
    return;
  }
  fn(msg.args ?? {})
    .then((result) => sendResponse({ result }))
    .catch((e) => sendResponse({ error: String(e?.message ?? e) }));
  return true;
});

function bytesToUrl(bytes, mime) {
  // Firefox arka plan sayfasında blob URL var; Chrome service worker'da yok, orada data URL kullanılır.
  if (typeof URL.createObjectURL === "function") {
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  }
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return `data:${mime};base64,${btoa(bin)}`;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "hve-download") return;

  let url = msg.url;
  if (msg.text !== undefined) url = bytesToUrl(new TextEncoder().encode(msg.text), msg.mime ?? "text/markdown;charset=utf-8");
  if (msg.base64 !== undefined) url = bytesToUrl(base64ToBytes(msg.base64), msg.mime ?? "application/octet-stream");

  api.downloads
    .download({ url, filename: msg.filename, conflictAction: "uniquify", saveAs: !!msg.saveAs })
    .then((id) => sendResponse({ ok: true, id }))
    .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e) }))
    .finally(() => {
      if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 120_000);
    });

  return true; // cevap asenkron
});
