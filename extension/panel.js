// Arşivleme panelinin görünümü (Shadow DOM: site CSS'i ile çakışmaz).
// Şablon sabittir; dışarıdan gelen hiçbir metin innerHTML'e girmez, hepsi textContent ile yazılır.
(() => {
  // 0-100 arası yüzde (taşma ve sıfıra bölme korumalı).
  const pct = (done, total) =>
    !(total > 0)
      ? 0
      : Math.max(0, Math.min(100, Math.round((done / total) * 100)));

  // Bitiş özetindeki rozetler. İçerik tamamlanmadıysa "alınan/toplam" gösterilir.
  const summaryItems = ({
    items = 0,
    total = 0,
    images = 0,
    files = 0,
    guides = 0,
  } = {}) => [
    {
      key: "items",
      label: "içerik",
      count: total && items !== total ? `${items}/${total}` : String(items),
    },
    { key: "images", label: "görsel", count: String(images) },
    { key: "files", label: "dosya", count: String(files) },
    { key: "guides", label: "rehber", count: String(guides) },
  ];

  const TEMPLATE = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      .box { font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e2e8f0;
             width: 320px; border: 1px solid #1f2d4d; border-radius: 14px; overflow: hidden;
             background: linear-gradient(180deg, #0f1a33 0%, #0a1222 100%);
             box-shadow: 0 10px 30px rgba(2, 6, 23, .55), 0 0 0 1px rgba(56, 189, 248, .05); }
      .head { display: flex; align-items: center; gap: 9px; padding: 10px 12px; cursor: pointer; user-select: none; }
      .head:hover { background: rgba(56, 189, 248, .05); }
      .head:focus-visible { outline: 2px solid #7dd3fc; outline-offset: -2px; }
      .logo { flex: none; width: 28px; height: 28px; padding: 4px; border-radius: 8px;
              background: rgba(56, 189, 248, .14); color: #38bdf8; }
      .title { font-weight: 700; font-size: 14px; letter-spacing: .2px; }
      .ver { font-size: 11px; font-weight: 600; padding: 1px 8px; border-radius: 999px;
             background: rgba(56, 189, 248, .14); color: #7dd3fc; }
      .chev { margin-left: auto; width: 16px; height: 16px; color: #8b9bb8; transition: transform .2s; }
      .collapsed .chev { transform: rotate(180deg); }
      .hline { height: 3px; background: #14213d; }
      .hbar { height: 100%; width: 0; background: linear-gradient(90deg, #38bdf8, #22c55e); transition: width .3s; }
      .body { padding: 8px 12px 12px; }
      .collapsed .body { display: none; }

      .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      button { font: 600 13px system-ui, sans-serif; padding: 7px 12px; border: 0; border-radius: 8px;
               color: #fff; cursor: pointer; transition: filter .15s, transform .1s; }
      button:hover:not(:disabled) { filter: brightness(1.12); }
      button:active:not(:disabled) { transform: translateY(1px); }
      button:focus-visible { outline: 2px solid #7dd3fc; outline-offset: 2px; }
      button:disabled { opacity: .55; cursor: wait; }
      .primary { background: linear-gradient(135deg, #0ea5e9, #16a34a); }
      .gray { background: #2a3a5e; }
      .red { background: #b91c1c; }

      .opts { margin-top: 8px; border-top: 1px solid #1a2745; padding-top: 4px; }
      .sw { display: flex; justify-content: space-between; align-items: center; gap: 10px;
            padding: 5px 0; color: #cbd5e1; cursor: pointer; }
      .sw input { appearance: none; -webkit-appearance: none; flex: none; position: relative; margin: 0;
                  width: 32px; height: 18px; border-radius: 999px; background: #2a3a5e; cursor: pointer;
                  transition: background .2s; }
      .sw input::before { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
                          border-radius: 50%; background: #e2e8f0; transition: transform .2s; }
      .sw input:checked { background: #0ea5e9; }
      .sw input:checked::before { transform: translateX(14px); }
      .sw input:focus-visible { outline: 2px solid #7dd3fc; outline-offset: 2px; }

      .prog { margin-top: 10px; }
      .progtxt { display: flex; justify-content: space-between; font-size: 12px; color: #8b9bb8; margin-bottom: 4px; }
      .track { height: 8px; border-radius: 999px; background: #14213d; overflow: hidden; }
      .bar { height: 100%; width: 0; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #22c55e);
             transition: width .3s; }

      .wait { margin-top: 10px; padding: 10px; border-radius: 10px; background: rgba(245, 158, 11, .08);
              border: 1.5px solid #f59e0b; color: #fde68a; animation: pulse 2s ease-out infinite; }
      .wtitle { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-weight: 700; font-size: 14px; }
      .wweek { font-weight: 600; font-size: 12px; padding: 1px 8px; border-radius: 999px;
               background: rgba(245, 158, 11, .2); color: #fbbf24; }
      .arrow { color: #f59e0b; }
      .wtext { margin-top: 6px; font-size: 12px; color: #fcd9a0; }
      @keyframes pulse {
        0% { box-shadow: 0 0 0 0 rgba(245, 158, 11, .45); }
        70% { box-shadow: 0 0 0 9px rgba(245, 158, 11, 0); }
        100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0); }
      }

      .sum { margin-top: 10px; padding: 10px; border-radius: 10px; background: rgba(34, 197, 94, .07);
             border: 1px solid rgba(34, 197, 94, .35); }
      .sumtitle { font-weight: 700; color: #86efac; margin-bottom: 6px; }
      .badges { display: flex; flex-wrap: wrap; gap: 6px; }
      .badge { display: inline-flex; gap: 5px; align-items: baseline; padding: 3px 10px; border-radius: 999px;
               background: #14233f; border: 1px solid #25375e; font-size: 12px; color: #94a3b8; }
      .badge b { color: #7dd3fc; font-size: 13px; }

      .log { margin-top: 8px; white-space: pre-wrap; word-break: break-word; color: #94a3b8;
             max-height: 180px; overflow: auto; font-size: 12px; }
      .log:empty, [hidden] { display: none !important; }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { animation: none !important; transition: none !important; }
      }
    </style>
    <div class="box" id="box">
      <div class="head" id="head" role="button" tabindex="0" aria-expanded="true" aria-controls="body"
           title="Paneli aç / küçült">
        <svg class="logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>
        </svg>
        <span class="title">HVE Arşiv</span>
        <span class="ver" id="ver"></span>
        <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>
      </div>
      <div class="hline"><div class="hbar" id="hbar"></div></div>
      <div class="body" id="body">
        <div class="row">
          <button id="all" class="primary">📚 Arşivle (.zip)</button>
          <button id="stop" class="red" hidden>⏹ Durdur ve kaydet</button>
        </div>
        <div class="opts">
          <label class="sw"><span>Görselleri de indir</span><input type="checkbox" id="imgs" checked></label>
          <label class="sw"><span>Lab dosyalarını da indir (.pcap vb.)</span><input type="checkbox" id="files" checked></label>
          <label class="sw"><span>Alıştırmalarda ortamı bekle, rehberi al</span><input type="checkbox" id="waitw" checked></label>
          <label class="sw"><span>Tek rehber indirirken konum sor</span><input type="checkbox" id="ask" checked></label>
        </div>
        <div class="prog" id="prog" hidden>
          <div class="progtxt"><span id="progtxt"></span><span id="progpct"></span></div>
          <div class="track" id="track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="bar" id="bar"></div>
          </div>
        </div>
        <div class="wait" id="wait" hidden>
          <div class="wtitle">
            <span class="wweek" id="waitweek"></span><span class="arrow">→</span><span id="waitname"></span>
          </div>
          <div class="wtext" id="waittext"></div>
          <div class="row" style="margin-top:8px">
            <button id="open" class="primary">↗ Alıştırmayı aç</button>
            <button id="skip" class="gray">Atla</button>
          </div>
        </div>
        <div class="sum" id="sum" hidden>
          <div class="sumtitle">✅ Arşiv hazır</div>
          <div class="badges" id="badges"></div>
        </div>
        <div class="log" id="log"></div>
      </div>
    </div>`;

  // Paneli kurar. onToggle(collapsed): kullanıcı başlığa tıklayınca çağrılır (durumu kaydetmek için).
  function create(version, { onToggle } = {}) {
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;left:16px;bottom:16px;z-index:2147483647";
    const shadow = host.attachShadow({ mode: "closed" });
    // innerHTML yerine DOMParser: şablon sabit, ama düğümler doğrudan aktarılır.
    const doc = new DOMParser().parseFromString(TEMPLATE, "text/html");
    for (const n of [...doc.head.childNodes, ...doc.body.childNodes])
      shadow.append(document.importNode(n, true));
    const $ = (id) => shadow.getElementById(id);
    $("ver").textContent = `v${version}`;

    const box = $("box"),
      head = $("head");
    const setCollapsed = (collapsed, notify = false) => {
      box.classList.toggle("collapsed", collapsed);
      head.setAttribute("aria-expanded", String(!collapsed));
      if (notify) onToggle?.(collapsed);
    };
    head.addEventListener("click", () =>
      setCollapsed(!box.classList.contains("collapsed"), true),
    );
    head.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        head.click();
      }
    });

    const setProgress = (done, total) => {
      const p = pct(done, total);
      $("prog").hidden = false;
      $("progtxt").textContent = `${done} / ${total}`;
      $("progpct").textContent = `%${p}`;
      $("bar").style.width = `${p}%`;
      $("hbar").style.width = `${p}%`;
      $("track").setAttribute("aria-valuenow", String(p));
    };
    const hideProgress = () => {
      $("prog").hidden = true;
      $("bar").style.width = "0";
      $("hbar").style.width = "0";
    };

    const showSummary = (counts) => {
      const badges = $("badges");
      badges.textContent = "";
      for (const it of summaryItems(counts)) {
        const el = document.createElement("span");
        el.className = "badge";
        const n = document.createElement("b");
        n.textContent = it.count;
        const l = document.createElement("span");
        l.textContent = it.label;
        el.append(n, l);
        badges.append(el);
      }
      $("sum").hidden = false;
    };
    const hideSummary = () => {
      $("sum").hidden = true;
    };

    return {
      host,
      $,
      setCollapsed,
      setProgress,
      hideProgress,
      showSummary,
      hideSummary,
    };
  }

  globalThis.HvePanel = { create, pct, summaryItems, TEMPLATE };
})();
