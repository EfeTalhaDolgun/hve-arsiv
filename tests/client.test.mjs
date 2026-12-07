// Eklentiyi sahte bir sunucuya karşı test eder: hve-envelope protokolü + Markdown dönüştürücü.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const subtle = crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (b) => Buffer.from(b).toString("base64url");
const unb = (s) => new Uint8Array(Buffer.from(s, "base64url"));
const EC = { name: "ECDH", namedCurve: "P-256" };

// --- sahte sunucu ---
const server = { keys: new Map() };
const DATA = {
  "/api/me/assignments": { rows: [
    { title: "1. Hafta Görevleri", contents: [
      { id: "cyber-kill-chain", type: "edu", title: { tr: "Cyber Kill Chain", en: "Cyber Kill Chain" } },
      { id: "file-hunter", type: "isn", title: { tr: "File Hunter", en: "File Hunter" } } ] } ] },
  "/api/contents/cyber-kill-chain": { title: { tr: "Cyber Kill Chain" }, description: { tr: "Açıklama" },
    sections: [ { id: "s1", kind: "material", title: { tr: "Giriş" }, body: { tr: "Metin **kalın**" } },
                { id: "s2", kind: "assessment", title: { tr: "Sınav" }, body: { tr: "" } } ],
    stepList: [ { sectionId: "s1", title: { tr: "" }, prompt: { tr: "Kaç aşama var?" }, answerType: "text", options: [], points: 0 },
                { sectionId: "s2", title: { tr: "" }, prompt: { tr: "İlk aşama?" }, answerType: "multiple_choice",
                  options: [{ text: { tr: "Keşif" } }, { text: { tr: "Silahlanma" } }], points: 0 } ] },
  "/api/contents/file-hunter": { type: "isn", title: { tr: "File Hunter" }, description: { tr: "FTP" }, sections: [],
    stepList: [ { sectionId: null, title: { tr: "Görev 1" }, prompt: { tr: "Hangi port(lar) açık?" }, answerType: "text", options: [], points: 2, placeholder: "**" } ] },
};

async function serverFetch(url, init = {}) {
  const u = new URL(url);
  if (u.pathname === "/api/transport/keys") {
    const pair = await subtle.generateKey(EC, true, ["deriveBits"]);
    const clientPub = await subtle.importKey("raw", unb(JSON.parse(init.body).publicKey), EC, false, []);
    const shared = await subtle.deriveBits({ name: "ECDH", public: clientPub }, pair.privateKey, 256);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const ikm = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
    const key = await subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode("hve-envelope v1") },
      ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const id = "k" + server.keys.size; server.keys.set(id, key);
    const pub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    return new Response(JSON.stringify({ enabled: true, id, publicKey: b64u(pub), salt: b64u(salt), now: Date.now() }),
      { headers: { "content-type": "application/json" } });
  }
  if (u.pathname.includes("/assets/")) { // şifresiz dosyalar (PDF, görsel)
    return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { headers: { "content-type": "application/pdf" } });
  }
  const key = server.keys.get(init.headers["x-hve-key"]);
  const seal = unb(init.headers["x-hve-seal"]);
  const sp = await subtle.decrypt({ name: "AES-GCM", iv: seal.subarray(0, 12), additionalData: enc.encode("seal") }, key, seal.subarray(12));
  const s = JSON.parse(dec.decode(sp));
  if (s.u !== u.pathname + u.search || s.m !== "GET") throw new Error("seal mismatch");
  const body = DATA[u.pathname];
  if (!body) return new Response("{}", { status: 404, headers: { "content-type": "application/json" } });
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`response:${s.n}`) }, key, enc.encode(JSON.stringify(body))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return new Response(out, { headers: { "content-type": "application/x-hve-envelope" } });
}

// --- eklentiyi gerçekteki gibi iki ayrı ortamda yükle: arka plan + content script ---
const load = (ctx, files) => {
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(readFileSync(new URL(`../extension/${f}`, import.meta.url), "utf8"), ctx);
};

// Arka plan: crypto-bg.js + background.js, sahte runtime.onMessage ile.
const listeners = [];
const bgCtx = { crypto, TextEncoder, TextDecoder, URL, btoa, atob, console,
  chrome: { runtime: { onMessage: { addListener: (fn) => listeners.push(fn) } }, downloads: {} } };
load(bgCtx, ["crypto-bg.js", "background.js"]);

// Mesajlar JSON'dan geçirilir (Chrome'daki gibi): ikili veri taşınamadığını da doğrular.
const sendMessage = (msg) => new Promise((resolve) => {
  const copy = JSON.parse(JSON.stringify(msg));
  for (const fn of listeners) {
    if (fn(copy, {}, (r) => resolve(JSON.parse(JSON.stringify(r)))) === true) return;
  }
  resolve(undefined);
});

// Content script: HveCrypto YOK, şifreleme mesajla arka plana gider.
const ctx = { crypto, TextEncoder, TextDecoder, URL, btoa, atob, fetch: serverFetch, console,
  location: { origin: "https://atolye.sibervatan.org" }, chrome: { runtime: { sendMessage } } };
load(ctx, ["hve-client.js", "markdown.js"]);
const { get } = ctx.HveClient, M = ctx.HveMarkdown;

test("content script'te şifreleme kodu yok, arka plana gidiyor", () => {
  assert.equal(ctx.HveCrypto, undefined);
  assert.equal(typeof bgCtx.HveCrypto.seal, "function");
});

test("şifreli istek atılıyor ve cevap çözülüyor", async () => {
  const a = await get("/me/assignments");
  assert.deepEqual([...a.rows.map((w) => M.weekName(w.title))], ["1. Hafta"]);
});

test("eğitim Markdown'a çevriliyor, sınav ayrı tutuluyor", async () => {
  const t = await get("/contents/cyber-kill-chain");
  const md = M.trainingMarkdown({ ...t, id: "cyber-kill-chain", type: "edu" });
  assert.match(md, /^# Cyber Kill Chain/);
  assert.match(md, /## 1\. Giriş/);
  assert.match(md, /Kaç aşama var\?/);
  assert.doesNotMatch(md, /İlk aşama\?/);

  const exam = M.trainingExamMarkdown(t);
  assert.match(exam, /1\. İlk aşama\?\n {3}- Keşif\n {3}- Silahlanma/);
});

test("alıştırma soruları puan ve cevap biçimiyle yazılıyor", async () => {
  const x = await get("/contents/file-hunter");
  const md = M.examMarkdown({ ...x, id: "file-hunter" });
  assert.match(md, /\*\*Görev 1:\*\* Hangi port\(lar\) açık\? \*\(\+2\)\*/);
  assert.match(md, /Cevap biçimi: `\*\*`/);
});

test("dosya adları temizleniyor", () => {
  assert.equal(M.safeName('a/b:c*?"<>| .'), "a-b-c------");
  assert.equal(M.safeName(""), "isimsiz");
});

test("hata durumunda HveError fırlatılıyor", async () => {
  await assert.rejects(get("/contents/yok"), (e) => e.name === "HveError" && e.status === 404);
});

test("şifresiz dosya (rehber PDF'i) ham byte olarak alınıyor", async () => {
  const pdf = await ctx.HveClient.bytes("/api/contents/file-hunter/assets/writeup.tr.pdf");
  assert.equal(new TextDecoder().decode(pdf), "%PDF");
});

test("site görselleri standart Markdown'a çevriliyor", () => {
  const images = new Map();
  const md = 'Metin\n\n:Image[img]{src="/api/contents/x/assets/nist-1a.webp" width="100%" center}\n' +
    'Satır içi :Image[Şema]{src="/api/contents/x/assets/nist-1a.webp"} ve :Image[img]{src="/api/contents/y/assets/nist-1a.webp"}';
  const out = M.localizeImages(md, images);
  assert.doesNotMatch(out, /:Image\[/);
  assert.match(out, /!\[\]\(<görseller\/nist-1a\.webp>\)/);
  assert.match(out, /!\[Şema\]\(<görseller\/nist-1a\.webp>\)/);
  assert.match(out, /!\[\]\(<görseller\/nist-1a-2\.webp>\)/); // aynı ad, farklı URL
  assert.equal(images.size, 2);
});

test("başlıksız :Image{...} ve :sub[...] çevriliyor", () => {
  const images = new Map();
  const out = M.localizeImages(M.cleanup(':Image{src="/api/contents/x/assets/ai-1.webp" center}\n:sub[Kaynak: ISC²]'), images);
  assert.match(out, /!\[\]\(<görseller\/ai-1\.webp>\)/);
  assert.match(out, /<sub>Kaynak: ISC²<\/sub>/);
});

test("lab dosyaları Markdown'da listeleniyor", () => {
  const data = { type: "lab", title: { tr: "Telnet" }, sections: [], stepList: [],
    attachments: [{ name: "telnet.pcap", size: 30033, md5: "abc", password: null, url: "/api/contents/t/assets/file.pcap" },
                  { name: "big.pcap", size: 5, url: "/api/contents/t/assets/big.pcap" }] };
  const md = M.examMarkdown(data, new Map([["/api/contents/t/assets/file.pcap", "telnet.pcap"]]));
  assert.match(md, /## Dosyalar/);
  assert.match(md, /- \[telnet\.pcap\]\(<dosyalar\/telnet\.pcap>\) — 29 KB · MD5 `abc`/);
  assert.match(md, /- big\.pcap — 1 KB \*\(indirilmedi\)\*/);
  assert.ok(md.indexOf("## Dosyalar") < md.indexOf("## Sorular"));
});

test("sınav dosyaları ve notu Sınav.md'ye, bilgi alanları başlığa gidiyor", () => {
  const data = { id: "nta", type: "edu", title: { tr: "Ağ Trafiği" }, difficulty: "easy", minutes: 150,
    category: { title: { tr: "Ağ" } },
    sections: [{ id: "m1", kind: "material", title: { tr: "Giriş" }, body: { tr: "Metin" }, info: { tr: "" } },
               { id: "ex", kind: "assessment", title: { tr: "Sınav" }, body: { tr: "" },
                 info: { tr: "Sınavı tamamlayabilmek için gerekli olan dosyaları buradan indirebilirsiniz." } }],
    stepList: [{ sectionId: "ex", prompt: { tr: "Soru?" }, options: [] }],
    attachments: [{ name: "capture.zip", sectionId: "ex", size: 28000, md5: "e9", password: "p@ssword",
                    url: "/api/contents/nta/assets/capture.zip" }] };
  const names = new Map([["/api/contents/nta/assets/capture.zip", "capture.zip"]]);
  const lesson = M.trainingMarkdown(data, names);
  assert.match(lesson, /\*\*Kategori:\*\* Ağ/);
  assert.match(lesson, /\*\*Zorluk:\*\* Kolay/);
  assert.match(lesson, /\*\*Tahmini süre:\*\* 2 sa 30 dk/);
  assert.doesNotMatch(lesson, /capture\.zip/);
  const exam = M.trainingExamMarkdown(data, names);
  assert.match(exam, /> ℹ️ Sınavı tamamlayabilmek/);
  assert.match(exam, /\[capture\.zip\]\(<dosyalar\/capture\.zip>\).*parola `p@ssword`/);
  assert.ok(exam.indexOf("## Dosyalar") < exam.indexOf("## Sorular"));
});

test("bölüm metnindeki başlıklar iç içe geçiyor, kod bloklarına dokunulmuyor", () => {
  const data = { type: "edu", title: { tr: "T" }, stepList: [],
    sections: [{ id: "a", kind: "material", title: { tr: "Giriş" },
      body: { tr: "# Giriş\n\nMetin\n\n## Alt\n\n```bash\n# yorum\n## değil\n```\n\n### Daha alt" } }] };
  const md = M.trainingMarkdown(data);
  assert.match(md, /## 1\. Giriş\n\nMetin/);          // tekrar eden "# Giriş" atıldı
  assert.match(md, /^#### Alt$/m);
  assert.match(md, /^##### Daha alt$/m);
  assert.match(md, /```bash\n# yorum\n## değil\n```/); // kod bloğu aynen
});

test("satır başındaki ```kod``` kod bloğu sanılmıyor", () => {
  const data = { type: "edu", title: { tr: "T" }, stepList: [],
    sections: [{ id: "a", kind: "material", title: { tr: "B" }, body: { tr: "```generate``` komutu\n\n## Alt" } }] };
  assert.match(M.trainingMarkdown(data), /^#### Alt$/m);
});

test("kod dışındaki <yer tutucular> kaçışlanıyor, kod ve linkler korunuyor", () => {
  const md = M.cleanup("Biçim: <platform>/[arch]/<single> ve `<port>` <sub>not</sub> <https://a.com>\n```\nnc <ip> <port>\n```");
  assert.match(md, /Biçim: \\<platform\\>\/\[arch\]\/\\<single\\>/);
  assert.match(md, /`<port>`/);
  assert.match(md, /<sub>not<\/sub>/);
  assert.match(md, /<https:\/\/a\.com>/);
  assert.match(md, /nc <ip> <port>/);
});
