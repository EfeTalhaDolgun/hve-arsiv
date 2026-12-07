// Sayfaya küçük bir panel ekler. Arşivleme haftaları sırayla gezer; sanal makineli alıştırmalarda
// kullanıcının ortamı açmasını bekleyip rehber PDF'ini alır ve sonunda her şeyi tek zip olarak kaydeder.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { get, bytes } = globalThis.HveClient;
  const M = globalThis.HveMarkdown;
  const { makeZip } = globalThis.HveZip;
  const ROOT = "Hackviser";
  const DELAY_MS = 400;      // istekler arası bekleme, sunucuyu yormamak için
  const POLL_MS = 5000;      // ortam açıldı mı kontrol aralığı
  const MAX_FILE = 100 * 1024 * 1024; // bundan büyük ek dosyalar atlanır

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const VERSION = api.runtime.getManifest().version;
  const today = () => new Date().toISOString().slice(0, 10);

  // Hata mesajı + hatanın çıktığı ilk birkaç satır (sorun bildirirken işe yarar).
  const describe = (e) => {
    const where = String(e?.stack ?? "").split("\n").filter(Boolean).slice(0, 3)
      .map((l) => l.replace(/^.*\/([^/]+\.js):(\d+):\d+.*$/, "$1:$2")).join(" ← ");
    console.error("[HVE Arşiv]", e);
    return `${e?.message ?? e}${where ? `\n(${where})` : ""}`;
  };

  const toBase64 = (u8) => {
    let bin = "";
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(bin);
  };

  // Hem Firefox hem Chrome MV3'te sendMessage geri çağırma verilmezse Promise döndürür.
  async function save(payload) {
    try {
      const res = await api.runtime.sendMessage({ type: "hve-download", ...payload });
      return res ?? { ok: false, error: "Arka plandan cevap gelmedi" };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }
  const cancelled = (res) => /cancel/i.test(res?.error ?? "");

  // Büyük ikili dosya (zip) kaydetme.
  // Firefox: arka plan blob URL ile indirir ve "Farklı kaydet" penceresi açar.
  // Chrome: service worker'da blob URL yok, data: URL'ler ~2 MB ile sınırlı; bu yüzden sayfa tarafında
  // blob + <a download> ile indirilir (konum sorma, Chrome'un kendi indirme ayarına göre olur).
  async function saveBinary(u8, filename, mime) {
    if (globalThis.browser) {
      return save({ base64: toBase64(u8), mime, filename, saveAs: true });
    }
    const url = URL.createObjectURL(new Blob([u8], { type: mime }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    return { ok: true };
  }

  const pagePath = (type, id) =>
    `/${type === "edu" ? "trainings" : type === "isn" ? "exercises" : "labs"}/${encodeURIComponent(id)}`;

  // ---- Ayarlar ----
  const settings = { askWriteup: true, waitWriteups: true, images: true, files: true, collapsed: false };
  const saveSetting = (key, value) => {
    settings[key] = value;
    api.storage?.local.set({ [key]: value }).catch(() => {});
  };

  // ---- Haftalar: sitenin sırasıyla (eski hafta önce) ----
  let indexPromise = null;
  function weekIndex() {
    indexPromise ??= get("/me/assignments").then((data) => {
      let rows = Array.isArray(data) ? data : data.rows ?? data.items ?? [];
      rows = [...rows].sort((a, b) => String(a.startAt ?? "").localeCompare(String(b.startAt ?? "")));
      const map = new Map();
      for (const w of rows) {
        for (const c of w.contents ?? []) {
          if (!map.has(c.id)) map.set(c.id, { week: M.weekName(w.title), title: M.L(c.title), type: c.type });
        }
      }
      return { rows, map };
    }).catch((e) => { indexPromise = null; throw e; });
    return indexPromise;
  }

  const contentFolder = (info) =>
    `${info.week}/${info.type === "edu" ? "Eğitimler" : "Sınavlar"}/${M.safeName(info.title)}`;

  // ---- Panel (görünüm: panel.js, Shadow DOM) ----
  const panel = globalThis.HvePanel.create(VERSION, { onToggle: (c) => saveSetting("collapsed", c) });
  const host = panel.host;
  const $ = panel.$;
  const btn = $("all"), stopBtn = $("stop"), askBox = $("ask"), waitBox = $("waitw"), imgBox = $("imgs"), fileBox = $("files");
  const waitBoxEl = $("wait"), waitText = $("waittext"), openBtn = $("open"), skipBtn = $("skip");
  const log = $("log");
  const status = (t) => { log.textContent = t; };

  api.storage?.local.get(settings).then((s) => {
    Object.assign(settings, s);
    fileBox.checked = settings.files;
    askBox.checked = settings.askWriteup;
    waitBox.checked = settings.waitWriteups;
    imgBox.checked = settings.images;
    panel.setCollapsed(settings.collapsed);
  }).catch(() => {});

  askBox.addEventListener("change", () => saveSetting("askWriteup", askBox.checked));
  waitBox.addEventListener("change", () => saveSetting("waitWriteups", waitBox.checked));
  imgBox.addEventListener("change", () => saveSetting("images", imgBox.checked));
  fileBox.addEventListener("change", () => saveSetting("files", fileBox.checked));

  // ---- Kullanıcı eylemleri (Atla / Durdur) ----
  let stopRequested = false;
  let actionResolver = null;
  const nextAction = () => new Promise((r) => { actionResolver = r; });
  const fire = (a) => { if (a === "stop") stopRequested = true; actionResolver?.(a); actionResolver = null; };
  skipBtn.addEventListener("click", () => fire("skip"));
  stopBtn.addEventListener("click", () => fire("stop"));

  // Rehber açılana kadar bekler. Dönüş: PDF byte'ları ya da null (atlandı / rehber yok).
  async function waitForWriteup(c, info, data) {
    const url = data.writeupFiles?.tr ?? data.writeupFile ?? data.writeupFiles?.en;
    if (!url) return null;

    const isOpen = async () => {
      const p = await get(`/contents/${encodeURIComponent(c.id)}/progress`);
      return (p?.writeup ?? p?.progress?.writeup) != null;
    };

    if (!(await isOpen())) {
      $("waitweek").textContent = info.week;
      $("waitname").textContent = info.title;
      waitText.textContent =
        `Bu alıştırmanın rehberi için ortamı başlatman gerekiyor. ` +
        `"Alıştırmayı aç" yeni sekmede açar; orada "Ortamı başlat"a bas. ` +
        `Ortam açılınca otomatik devam ederim. Bu sekmeyi kapatma.`;
      openBtn.onclick = () => window.open(location.origin + pagePath(c.type, c.id), "_blank");
      waitBoxEl.hidden = false;
      panel.setCollapsed(false); // küçültülmüşse kullanıcı beklediğimi görsün
      const oldTitle = document.title;
      document.title = `⏳ ${info.title} — ortam bekleniyor`;
      try {
        for (;;) {
          const action = await Promise.race([sleep(POLL_MS).then(() => "tick"), nextAction()]);
          if (action === "skip") return null;
          if (action === "stop") return null;
          if (await isOpen()) break;
        }
      } finally {
        waitBoxEl.hidden = true;
        document.title = oldTitle;
      }
    }
    status(`📄 ${info.title} rehberi alınıyor…`);
    return bytes(url);
  }

  function indexMarkdown(entries, skipped) {
    const lines = [
      "# Hackviser Arşivi — İçindekiler", "",
      `Oluşturulma: ${today()}`, "",
      "Klasör yapısı: `<Hafta>/Eğitimler/<Eğitim>/` (ders içeriği + Sınav.md) ve",
      "`<Hafta>/Sınavlar/<Lab veya Alıştırma>/` (Sorular.md, varsa Rehber.pdf).", "",
    ];
    let week = null;
    for (const e of entries) {
      if (e.week !== week) { week = e.week; lines.push(`## ${week}`, ""); }
      const kind = e.type === "edu" ? "Eğitim" : e.type === "isn" ? "Alıştırma" : "Laboratuvar";
      const imgs = e.images ? ` + ${e.images} görsel (\`${M.IMG_DIR}/\`)` : "";
      lines.push(`- **${e.title}** (${kind}): ${e.files.map((f) => `\`${f}\``).join(", ")}${imgs}`);
    }
    if (skipped.length) {
      lines.push("", "## Rehberi alınmayanlar", "", ...skipped.map((s) => `- ${s}`));
    }
    return lines.join("\n") + "\n";
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    stopBtn.hidden = false;
    stopRequested = false;
    panel.hideSummary();
    panel.hideProgress();
    const files = [];
    const entries = [];
    const failed = [];
    const skippedWriteups = [];
    let total = 0;
    let imageCount = 0;
    let fileCount = 0;
    try {
      status("Haftalar alınıyor…");
      const { rows } = await weekIndex();
      const items = rows.flatMap((w) => (w.contents ?? []).map((c) => ({ w, c })));
      total = items.length;
      if (!total) throw new Error("Atanmış içerik bulunamadı.");
      panel.setProgress(0, total);

      for (const [i, { w, c }] of items.entries()) {
        if (stopRequested) break;
        const info = { week: M.weekName(w.title), title: M.L(c.title), type: c.type };
        status(`${i + 1}/${total} • ${info.week} • ${info.title}`);
        try {
          const data = await get(`/contents/${encodeURIComponent(c.id)}`);
          data.id ??= c.id;
          data.type ??= c.type;
          const dir = contentFolder(info);
          const name = M.safeName(info.title);
          const added = [];
          const images = new Map(); // görsel URL -> dosya adı (bu klasör için)
          // Ekli dosyalar (lab .pcap vb.): indirilecekleri baştan belirle ki Markdown'da linklensin.
          const fileNames = new Map();
          if (settings.files) {
            for (const a of M.attachmentList(data)) {
              if (a.size && a.size > MAX_FILE) {
                failed.push(`${info.title}: ${a.name} çok büyük (${M.fmtSize(a.size)}), atlandı`);
                continue;
              }
              let name = M.safeName(a.name ?? a.url.split("/").pop());
              const used = new Set(fileNames.values());
              for (let k = 2; used.has(name); k++) name = name.replace(/(\.[^.]+)?$/, `-${k}$1`);
              fileNames.set(a.url, name);
            }
          }
          const add = (file, content) => {
            if (content.text !== undefined) {
              content.text = M.cleanup(content.text);
              if (settings.images) content.text = M.localizeImages(content.text, images);
            }
            files.push({ name: `${ROOT}/${dir}/${file}`, ...content });
            added.push(`${dir}/${file}`);
          };

          if (c.type === "edu") {
            add(`${name}.md`, { text: M.trainingMarkdown(data, fileNames) });
            const exam = M.trainingExamMarkdown(data, fileNames);
            if (exam) add("Sınav.md", { text: exam });
          } else {
            add("Sorular.md", { text: M.examMarkdown(data, fileNames) });
            const hasWriteup = data.writeupFile || data.writeupFiles;
            if (hasWriteup && settings.waitWriteups && !stopRequested) {
              const pdf = await waitForWriteup(c, info, data);
              if (pdf) {
                add("Rehber.pdf", { bytes: pdf });
                status(`✅ ${info.title} rehberi alındı. Ortamı durdurmayı unutma!`);
                await sleep(1500);
              } else {
                skippedWriteups.push(`${info.week} → ${info.title}`);
              }
            } else if (hasWriteup) {
              skippedWriteups.push(`${info.week} → ${info.title}`);
            }
          }
          // Görselleri indir (şifresiz normal istek). Biri alınamazsa diğerleri devam eder.
          let imgOk = 0;
          for (const [url, file] of images) {
            if (stopRequested) break;
            status(`${i + 1}/${total} • ${info.title} • görsel ${imgOk + 1}/${images.size}`);
            try {
              files.push({ name: `${ROOT}/${dir}/${M.IMG_DIR}/${file}`, bytes: await bytes(url) });
              imgOk++;
            } catch (e) {
              failed.push(`${info.title} görseli ${file}: ${e.message}`);
            }
            await sleep(150);
          }
          imageCount += imgOk;

          // Ekli dosyaları indir.
          for (const [url, file] of fileNames) {
            if (stopRequested) break;
            status(`${i + 1}/${total} • ${info.title} • dosya: ${file}`);
            try {
              files.push({ name: `${ROOT}/${dir}/${M.FILE_DIR}/${file}`, bytes: await bytes(url) });
              added.push(`${dir}/${M.FILE_DIR}/${file}`);
              fileCount++;
            } catch (e) {
              failed.push(`${info.title} dosyası ${file}: ${e.message}`);
            }
            await sleep(150);
          }
          entries.push({ ...info, files: added, images: imgOk });
        } catch (e) {
          failed.push(`${info.title}: ${describe(e)}`);
        }
        panel.setProgress(i + 1, total);
        await sleep(DELAY_MS);
      }

      if (!files.length) throw new Error("Hiçbir içerik alınamadı.\n" + failed.join("\n"));
      files.unshift({ name: `${ROOT}/_İçindekiler.md`, text: indexMarkdown(entries, skippedWriteups) });

      status("Zip hazırlanıyor… Kaydetme penceresinden konumu seç.");
      const zip = makeZip(files);
      const res = await saveBinary(zip, `Hackviser-Arsiv-${today()}.zip`, "application/zip");

      if (res.ok) {
        const pdfs = files.filter((f) => f.name.endsWith("Rehber.pdf")).length;
        panel.showSummary({ items: entries.length, total, images: imageCount, files: fileCount, guides: pdfs });
        status(`✅ ${entries.length}/${total} içerik, ${imageCount} görsel, ${fileCount} lab dosyası, ${pdfs} rehber zip'e eklendi.` +
          (stopRequested ? "\n(Yarıda durduruldu.)" : "") +
          (skippedWriteups.length ? `\n⏭ Rehberi alınmayan: ${skippedWriteups.length}` : "") +
          (failed.length ? `\n❌ ${failed.length} hata:\n` + failed.join("\n") : ""));
      } else {
        status(cancelled(res) ? "Kaydetme iptal edildi." : `❌ Kaydedilemedi: ${res.error}`);
      }
    } catch (e) {
      status(`❌ ${describe(e)}\nSürüm: ${VERSION}`);
    } finally {
      btn.disabled = false;
      stopBtn.hidden = true;
      waitBoxEl.hidden = true;
    }
  });

  document.documentElement.appendChild(host);

  // ---- "Rehberi aç" tıklaması: tek rehberi kaydet ----
  document.addEventListener("click", async (e) => {
    const link = e.target.closest?.("a.content-writeup-open");
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();

    const href = new URL(link.getAttribute("href"), location.origin).href;
    const slug = decodeURIComponent(href.split("/contents/")[1]?.split("/")[0] ?? "");
    const lang = href.match(/writeup\.(\w+)\.pdf/)?.[1];
    const suffix = lang && lang !== "tr" ? `.${lang}` : "";

    let info = null;
    try { info = (await weekIndex()).map.get(slug) ?? null; } catch { /* hafta bulunamazsa Diğer/ */ }
    const title = M.safeName(info?.title ?? slug);
    const dir = info ? contentFolder(info) : `Diğer/${title}`;

    // Konum soruluyorsa sadece dosya adı önerilir; sorulmuyorsa İndirilenler/Hackviser/<hafta>/... altına gider.
    const filename = settings.askWriteup ? `${title} - Rehber${suffix}.pdf` : `${ROOT}/${dir}/Rehber${suffix}.pdf`;

    status("Rehber indiriliyor…");
    const res = await save({ url: href, filename, saveAs: settings.askWriteup });
    if (res.ok) {
      status(`✅ Rehber kaydedildi (${dir}).`);
    } else if (cancelled(res)) {
      status("Kaydetme iptal edildi.");
    } else {
      status(`❌ Rehber indirilemedi: ${res.error}`);
      window.open(href, "_blank", "noopener"); // sitenin normal davranışına dön
    }
  }, true);
})();
