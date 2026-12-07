// Panelin saf yardımcılarını ve şablon güvenlik/erişilebilirlik kurallarını test eder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = (f) => readFileSync(new URL(`../extension/${f}`, import.meta.url), "utf8");

const ctx = {};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src("panel.js"), ctx);
const { pct, summaryItems, TEMPLATE } = ctx.HvePanel;

test("pct sınırlar içinde kalır ve sıfıra bölmez", () => {
  assert.equal(pct(0, 0), 0);
  assert.equal(pct(3, 12), 25);
  assert.equal(pct(12, 12), 100);
  assert.equal(pct(20, 12), 100);
  assert.equal(pct(-1, 12), 0);
  assert.equal(pct(1, undefined), 0);
});

test("özet rozetleri sayıları ve tamamlanmayan içeriği gösterir", () => {
  const all = summaryItems({ items: 10, total: 10, images: 42, files: 3, guides: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(all.map((b) => [b.key, b.count]))),
    [["items", "10"], ["images", "42"], ["files", "3"], ["guides", "2"]]);
  assert.equal(summaryItems({ items: 4, total: 10 })[0].count, "4/10");
  assert.equal(summaryItems()[0].count, "0");
});

test("content.js'in kullandığı tüm id'ler şablonda var", () => {
  const ids = ["all", "stop", "ver", "imgs", "files", "waitw", "ask", "wait", "waittext", "open", "skip", "log",
    "waitweek", "waitname", "prog", "bar", "sum", "badges"];
  for (const id of ids) assert.match(TEMPLATE, new RegExp(`id="${id}"`), `id eksik: ${id}`);
});

test("şablon sabit (${} yok) ve eklentide innerHTML kullanılmıyor", () => {
  assert.ok(!TEMPLATE.includes("${"));
  for (const f of ["panel.js", "content.js"]) {
    const code = src(f).replace(/\/\/.*$/gm, ""); // yorumlar sayılmaz
    assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/, f);
  }
});

test("prefers-reduced-motion animasyonları kapatır", () => {
  assert.match(TEMPLATE, /prefers-reduced-motion:\s*reduce[\s\S]*animation:\s*none/);
});

test("manifest panel.js'i content.js'ten önce yüklüyor", () => {
  const js = JSON.parse(src("manifest.json")).content_scripts[0].js;
  assert.ok(js.indexOf("panel.js") !== -1 && js.indexOf("panel.js") < js.indexOf("content.js"));
});
