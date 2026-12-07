// API'den gelen içerik verisini Markdown'a çeviren yardımcılar.
(() => {
  const LANG = "tr";

  // {tr, en} biçimindeki alanlardan seçili dili, yoksa diğerini döndürür.
  const L = (v) => {
    if (v == null) return "";
    if (typeof v === "string") return v;
    return v[LANG] ?? v.en ?? v.tr ?? Object.values(v).find((x) => typeof x === "string") ?? "";
  };

  // Windows/macOS/Linux'ta geçerli dosya/klasör adı.
  const safeName = (s) =>
    (s || "isimsiz")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "")
      .replace(/[. ]+$/, "")
      .slice(0, 100) || "isimsiz";

  // "1. Hafta Görevleri" -> "1. Hafta"
  const weekName = (title) => safeName(L(title).replace(/\s*Görevleri\s*$/i, "").replace(/\s*Tasks\s*$/i, ""));

  const isAssessment = (s) => s?.kind === "assessment" || s?.type === "assessment";

  // Bir sorunun metni, şıkları ve puanı (alan adları içerik tipine göre değişebiliyor).
  function questionLines(q, i) {
    const title = L(q.title).trim();
    const text = L(q.prompt ?? q.question ?? q.text).trim();
    const pts = q.points;
    const label = title && text ? `**${title}:** ${text}` : text || title || "*(soru metni yok)*";
    const out = [`${i + 1}. ${label}${pts ? ` *(+${pts})*` : ""}`];
    for (const o of Array.isArray(q.options) ? q.options : []) {
      const t = L(typeof o === "object" ? o.text : o).trim();
      if (t) out.push(`   - ${t}`);
    }
    if (q.answerType === "text" && q.placeholder) out.push(`   - Cevap biçimi: \`${q.placeholder}\``);
    return out;
  }

  // Sorular stepList içinde gelir; sectionId ile bölüme bağlanır (alıştırmalarda null).
  const steps = (data) => (Array.isArray(data.stepList) ? data.stepList : []);
  const stepsOf = (data, sectionId) => steps(data).filter((q) => q.sectionId === sectionId);

  function collectQuestions(data, onlyAssessment) {
    if (!onlyAssessment) return steps(data);
    const ids = new Set((data.sections ?? []).filter(isAssessment).map((s) => s.id));
    return steps(data).filter((q) => ids.has(q.sectionId));
  }

  const DIFFICULTY = {
    basic: "Temel", very_easy: "Çok kolay", easy: "Kolay", medium: "Orta", hard: "Zor", very_hard: "Çok zor", expert: "Uzman",
  };
  const minutesText = (m) => (m >= 60 ? `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ""}` : `${m} dk`);

  function header(data, kind) {
    const title = L(data.title);
    const lines = [`# ${title}`, ""];
    const meta = [];
    if (kind) meta.push(`**Tür:** ${kind}`);
    if (L(data.category?.title)) meta.push(`**Kategori:** ${L(data.category.title)}`);
    if (data.difficulty) meta.push(`**Zorluk:** ${DIFFICULTY[data.difficulty] ?? data.difficulty}`);
    if (Number(data.minutes) > 0) meta.push(`**Tahmini süre:** ${minutesText(Number(data.minutes))}`);
    const machines = (Array.isArray(data.machines) ? data.machines : []).map((m) => m?.name).filter(Boolean);
    if (machines.length) meta.push(`**Hedef makine:** ${machines.join(", ")}`);
    if (Number(data.points) > 0) meta.push(`**Toplam puan:** ${data.points}`);
    if (data.id) meta.push(`**Kaynak:** https://atolye.sibervatan.org/${data.type === "edu" ? "trainings" : data.type === "isn" ? "exercises" : "labs"}/${data.id}`);
    if (meta.length) lines.push(meta.join("  \n"), "");
    const desc = (L(data.description) || L(data.summary)).trim();
    if (desc) lines.push(desc, "", "---", "");
    return lines;
  }

  // Eğitimin ders içeriği (sınav bölümleri hariç).
  // Sınav bölümlerinin id'leri: bu bölümlere bağlı dosyalar Sınav.md'ye gider.
  const assessmentIds = (data) => new Set((data.sections ?? []).filter(isAssessment).map((s) => s.id));
  const sectionNote = (s) => {
    const info = L(s.info).trim();
    return info ? [`> ℹ️ ${info.replace(/\n/g, "\n> ")}`, ""] : [];
  };

  // Bölüm metnindeki başlıkları bölüm başlığımızın (##) altına iter: "# X" -> "### X", "## Y" -> "#### Y".
  // Metin bölüm başlığıyla aynı "# Başlık" satırıyla başlıyorsa o satır atılır (tekrar olmasın).
  // Kod blokları (``` veya ~~~) içindeki satırlara dokunulmaz; oradaki # işaretleri yorumdur.
  function nestBody(body, sectionTitle) {
    const out = [];
    let fence = null;
    let first = true;
    for (const line of body.split("\n")) {
      // CommonMark: ``` açılışının devamında ` varsa (```kod``` gibi) bu bir kod bloğu değil, satır içi koddur.
      const m = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      const f = m && !(m[1][0] === "`" && m[2].includes("`")) ? m : null;
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
        out.push(line);
        continue;
      }
      if (f) { fence = f[1]; out.push(line); first = false; continue; }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        if (first && h[1].length === 1 && h[2].trim().toLocaleLowerCase("tr") === sectionTitle.trim().toLocaleLowerCase("tr")) {
          first = false;
          continue;
        }
        out.push(`${"#".repeat(Math.min(6, h[1].length + 2))} ${h[2]}`);
      } else {
        out.push(line);
      }
      if (line.trim()) first = false;
    }
    return out.join("\n").replace(/^\s*\n/, "");
  }

  function trainingMarkdown(data, fileNames = new Map()) {
    const lines = header(data, "Eğitim");
    const sections = (data.sections ?? []).filter((s) => !isAssessment(s));
    sections.forEach((s, i) => {
      lines.push(`## ${i + 1}. ${L(s.title)}`, "");
      lines.push(...sectionNote(s));
      lines.push(nestBody(L(s.body).trim(), L(s.title)).trim() || "*(içerik yok)*", "");
      const qs = stepsOf(data, s.id);
      if (qs.length) {
        lines.push("### Bölüm soruları", "");
        qs.forEach((q, j) => lines.push(...questionLines(q, j)));
        lines.push("");
      }
      if (i < sections.length - 1) lines.push("---", "");
    });
    const exam = assessmentIds(data);
    const files = attachmentsMarkdown(data, fileNames, (a) => !exam.has(a.sectionId));
    if (files) lines.push("---", "", files);
    return lines.join("\n") + "\n";
  }

  // Eğitimin sonundaki sınav: not, gerekli dosyalar ve sorular. Sınav yoksa null.
  function trainingExamMarkdown(data, fileNames = new Map()) {
    const qs = collectQuestions(data, true);
    if (!qs.length) return null;
    const exam = assessmentIds(data);
    const lines = [`# ${L(data.title)} — Sınav`, ""];
    for (const s of (data.sections ?? []).filter(isAssessment)) {
      lines.push(...sectionNote(s));
      const body = L(s.body).trim();
      if (body) lines.push(body, "");
    }
    const files = attachmentsMarkdown(data, fileNames, (a) => exam.has(a.sectionId));
    if (files) lines.push(files);
    lines.push("## Sorular", "");
    qs.forEach((q, i) => lines.push(...questionLines(q, i), ""));
    return lines.join("\n") + "\n";
  }

  // Lab / alıştırma: açıklama + sorulan sorular.
  // fileNames: Map(ek dosya URL -> zip'teki ad); verilirse "Dosyalar" bölümü eklenir.
  function examMarkdown(data, fileNames = new Map()) {
    const kind = data.type === "isn" ? "Alıştırma" : "Laboratuvar";
    const lines = header(data, kind);
    for (const s of data.sections ?? []) {
      const body = L(s.body).trim();
      if (body && !isAssessment(s)) lines.push(`## ${L(s.title) || "Hakkında"}`, "", nestBody(body, L(s.title)), "");
    }
    const files = attachmentsMarkdown(data, fileNames);
    if (files) lines.push(files);
    const qs = collectQuestions(data, false);
    lines.push("## Sorular", "");
    if (qs.length) qs.forEach((q, i) => lines.push(...questionLines(q, i), ""));
    else lines.push("*(soru bulunamadı)*", "");
    return lines.join("\n") + "\n";
  }

  // Sitenin görsel biçimi:  :Image[alt]{src="/api/contents/x/assets/y.webp" width="100%" ...}
  // Bunu standart Markdown'a çevirir:  ![alt](<görseller/y.webp>)
  // images: Map(url -> dosya adı); aynı klasördeki dosyalar arasında paylaşılır.
  // [alt] kısmı isteğe bağlı: :Image{src="..."} biçimi de var.
  const IMAGE_RE = /:Image(?:\[([^\]]*)\])?\{([^}]*)\}/g;
  const IMG_DIR = "görseller";

  function localizeImages(md, images) {
    return md.replace(IMAGE_RE, (whole, alt = "", attrs) => {
      const src = attrs.match(/src="([^"]+)"/)?.[1];
      if (!src) return whole;
      let file = images.get(src);
      if (!file) {
        const base = safeName(decodeURIComponent(src.split("?")[0].split("/").pop() || "gorsel"));
        file = base;
        const used = new Set(images.values());
        for (let i = 2; used.has(file); i++) file = base.replace(/(\.[^.]+)?$/, `-${i}$1`);
        images.set(src, file);
      }
      const text = alt && alt !== "img" ? alt : "";
      return `![${text}](<${IMG_DIR}/${file}>)`;
    });
  }

  // Sitenin diğer metin biçimleri: :sub[dipnot] -> <sub>dipnot</sub>
  // Kod dışındaki <platform>, <port> gibi yer tutucular Markdown görüntüleyicilerde HTML etiketi sanılıp
  // gizlenir; bunları \<platform\> olarak kaçışlar. Gerçek HTML etiketlerine ve koda dokunmaz.
  const HTML_TAGS = new Set(("a abbr b br blockquote code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img " +
    "ins kbd li mark ol p pre s small span strong sub summary sup table tbody td th thead tr u ul").split(" "));

  function escapePlaceholders(md) {
    let fence = null;
    return md.split("\n").map((line) => {
      const m = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      const f = m && !(m[1][0] === "`" && m[2].includes("`")) ? m[1] : null;
      if (fence) {
        if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
        return line;
      }
      if (f) { fence = f; return line; }
      // satır içi kodu ve <...> link hedeflerini koru
      return line.split(/(`+[^`]*`+|\]\(<[^>]*>\))/).map((part, i) =>
        i % 2 ? part : part.replace(/<(\/?)([A-Za-z][\w-]*)([^<>]*)>/g, (whole, slash, tag, rest) =>
          HTML_TAGS.has(tag.toLowerCase()) || /^:|@/.test(rest) || /@/.test(tag) // <https://..> ve e-posta linkleri
            ? whole : `\\<${slash}${tag}${rest}\\>`)).join("");
    }).join("\n");
  }

  const cleanup = (md) => escapePlaceholders(md.replace(/:sub\[([^\]]*)\]/g, "<sub>$1</sub>"));

  // Ekli dosyalar (lab'lardaki .pcap gibi). Dosya adı: Map(url -> ad), aynı klasörde çakışmasın.
  const FILE_DIR = "dosyalar";
  const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  function attachmentList(data) {
    return (Array.isArray(data.attachments) ? data.attachments : []).filter((a) => a?.url);
  }

  function attachmentsMarkdown(data, names, filter = () => true) {
    const list = attachmentList(data).filter(filter);
    if (!list.length) return "";
    const lines = ["## Dosyalar", ""];
    for (const a of list) {
      const file = names.get(a.url) ?? safeName(a.name ?? a.url.split("/").pop());
      const meta = [a.size ? fmtSize(a.size) : null, a.md5 ? `MD5 \`${a.md5}\`` : null,
        a.password ? `parola \`${a.password}\`` : null].filter(Boolean).join(" · ");
      lines.push(names.has(a.url)
        ? `- [${a.name ?? file}](<${FILE_DIR}/${file}>)${meta ? ` — ${meta}` : ""}`
        : `- ${a.name ?? file}${meta ? ` — ${meta}` : ""} *(indirilmedi)*`);
    }
    return lines.join("\n") + "\n\n";
  }

  globalThis.HveMarkdown = {
    L, safeName, weekName, trainingMarkdown, trainingExamMarkdown, examMarkdown, localizeImages, cleanup,
    attachmentList, attachmentsMarkdown, fmtSize, IMG_DIR, FILE_DIR,
  };
})();
