// part-1 · ส่วนหนึ่งของ check-actress-alias.mjs บรรทัด 1 ถึง 260 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อมูลตัวอย่าง หนังผู้ใหญ่ 3 เรื่อง คนเดียวกันสามชื่อ · ตรรกะของตัวรวมชื่อ (import ไฟล์ ts ผ่าน vite) · ตัวสะกดคุนเร (BUGS ข้อ 520) · ชื่อสลับนามสกุลกับชื่อต้น (BUGS ข้อ 518)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(new globalThis.URL("../check-actress-alias.mjs", import.meta.url).href)(
  "playwright",
);

const act = (name, aliases = []) => ({ name, romaji: name, kanji: "", aliases });
const META = {
  av1: {
    movieId: "av1",
    code: "NHDTC-272",
    titleOrig: "Train",
    titleEn: "",
    releaseDate: "",
    studio: "Natural High",
    label: "",
    series: "",
    director: "",
    actresses: [act("Mizuki Mei"), act("Kurimiya Futaba", ["Mochino Yogi", "Shitara Yuuhi"])],
    tags: [],
    coverUrl: "",
    source: "JavLibrary",
    updatedAt: "1",
  },
  av2: {
    movieId: "av2",
    code: "OLD-001",
    titleOrig: "Old",
    titleEn: "",
    releaseDate: "",
    studio: "Old Studio",
    label: "",
    series: "",
    director: "",
    actresses: [act("Mochino Yogi")],
    tags: [],
    coverUrl: "",
    source: "r18.dev",
    updatedAt: "1",
  },
  av3: {
    movieId: "av3",
    code: "NEW-002",
    titleOrig: "New",
    titleEn: "",
    releaseDate: "",
    studio: "New Studio",
    label: "",
    series: "",
    director: "",
    actresses: [act("Hanasaki Rin")],
    tags: [],
    coverUrl: "",
    source: "r18.dev",
    updatedAt: "1",
  },
};

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((meta) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver ??= {};
  window.__aliasMeta = meta;
  window.__setCalls = [];
  // คำตอบเดิมของระบบจำลอง (แบบ check-audit161) ปิด __fxOver ชั่วคราวตอนเรียก
  window.__fxOverBase = new Proxy(
    {},
    {
      get: (_, c) => (x) => {
        const o = window.__fxOver;
        window.__fxOver = undefined;
        const r = window.__TAURI_INTERNALS__.invoke(c, x);
        window.__fxOver = o;
        return r;
      },
    },
  );
  window.__fxOver.jav_meta_list = new AF("a", "return Object.values(window.__aliasMeta);");
  window.__fxOver.get_library = new AF(
    "a",
    `
    const r = await window.__fxOverBase.get_library(a);
    const base = r.movies[0];
    const mk = (id, code) => ({ ...structuredClone(base), id, name: code, path: "D:\\\\AV\\\\" + code + ".mkv", root: "D:\\\\AV" });
    return { ...r, movies: [...r.movies, mk("av1", "NHDTC-272"), mk("av2", "OLD-001"), mk("av3", "NEW-002")], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: 3, error: null }] };`,
  );
  window.__fxOver.get_settings = new AF(
    "a",
    `
    const r = await window.__fxOverBase.get_settings(a);
    Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javFavActresses: ["Kurimiya Futaba", "Mochino Yogi"], javNameMode: "romaji", javActressAliases: {} });
    window.__S = r.settings;
    return r;`,
  );
  // ค่าตั้งชุดเดียวกับที่ get_settings ส่ง (ตัวเดิมของระบบจำลองคืนชุดตั้งต้นซึ่งไม่มีโฟลเดอร์หนังผู้ใหญ่)
  window.__fxOver.set_settings = new AF(
    "a",
    "window.__setCalls.push(a.patch); Object.assign(window.__S, a.patch); return window.__S;",
  );
}, META);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1500);

// ---------------------------------------------------------------- ตรรกะของตัวรวมชื่อ (import ไฟล์ ts ผ่าน vite)
const logic = await p.evaluate(async (meta) => {
  const m = await import("/src/lib/actressAlias.ts");
  m.setAliasMeta(meta);
  m.setActressAliases({});
  const r = {};
  r.sameGroup =
    m.aliasKey("Mochino Yogi") === m.aliasKey("Kurimiya Futaba") &&
    m.aliasKey("shitara yuuhi") === m.aliasKey("Kurimiya Futaba");
  r.otherApart = m.aliasKey("Mizuki Mei") !== m.aliasKey("Kurimiya Futaba");
  r.canonOld = m.canonName("Mochino Yogi");
  r.oldIs = m.actressIs(meta.av2.actresses[0], "Kurimiya Futaba");
  r.aliasesWeb = m.aliasesOf("Kurimiya Futaba");
  r.rinApart = !m.actressIs(meta.av3.actresses[0], "Kurimiya Futaba");
  m.setActressAliases({ "Kurimiya Futaba": ["Hanasaki Rin"] });
  r.rinJoined = m.actressIs(meta.av3.actresses[0], "Kurimiya Futaba");
  r.aliasesBoth = m.aliasesOf("Kurimiya Futaba");
  m.setActressAliases({ "Hanasaki Rin": ["Kurimiya Futaba"] });
  r.manualWins = m.canonName("Mochino Yogi");
  r.addRemove = [
    JSON.stringify(m.withAlias({}, "A", "B")),
    JSON.stringify(m.withAlias({ a: ["B"] }, "A", "b")),
    JSON.stringify(m.withAlias({}, "A", "a")),
    JSON.stringify(m.withoutAlias({ A: ["B", "C"] }, "b")),
    JSON.stringify(m.withoutAlias({ A: ["B"] }, "B")),
  ];
  m.setActressAliases({});
  return r;
}, META);
check("ตรรกะ ชื่ออื่นที่เว็บบอก (Mochino Yogi Shitara Yuuhi) อยู่กลุ่มเดียวกับ Kurimiya Futaba ไม่สนตัวพิมพ์", logic.sameGroup, logic);
check("ตรรกะ นักแสดงคนอื่นในเรื่องเดียวกัน (Mizuki Mei) ไม่ถูกรวม", logic.otherApart, logic);
check("ตรรกะ ชื่อเก่าได้ชื่อหลักที่เว็บวางไว้ Kurimiya Futaba", logic.canonOld === "Kurimiya Futaba", logic.canonOld);
check("ตรรกะ เรื่องที่ใช้ชื่อเก่านับเป็นหนังของ Kurimiya Futaba", logic.oldIs, logic.oldIs);
check(
  "ตรรกะ ชื่ออื่นจากเว็บสองชื่อ ไม่ใช่ชื่อที่ตั้งเอง",
  JSON.stringify(logic.aliasesWeb) ===
    JSON.stringify([
      { name: "Mochino Yogi", manual: false },
      { name: "Shitara Yuuhi", manual: false },
    ]),
  logic.aliasesWeb,
);
check("ตรรกะ คนที่ไม่ได้ผูกยังแยกกัน (Hanasaki Rin)", logic.rinApart, logic.rinApart);
check(
  "ตรรกะ ผูกด้วยมือแล้วรวมกลุ่ม และชื่อที่ตั้งเองติดป้ายตั้งเอง",
  logic.rinJoined && logic.aliasesBoth.some((x) => x.name === "Hanasaki Rin" && x.manual),
  logic.aliasesBoth,
);
check("ตรรกะ ชื่อหลักที่ตั้งเองชนะชื่อหลักจากเว็บ", logic.manualWins === "Hanasaki Rin", logic.manualWins);
check(
  "ตรรกะ เพิ่มชื่ออื่นไม่ซ้ำ ไม่ผูกชื่อกับตัวเอง และเอาออกแล้วแถวที่ว่างหายไป",
  JSON.stringify(logic.addRemove) === JSON.stringify(['{"A":["B"]}', '{"a":["B"]}', "{}", '{"A":["C"]}', "{}"]),
  logic.addRemove,
);

// ---------------------------------------------------------------- ตัวสะกดคุนเร (BUGS ข้อ 520)
const spell = await p.evaluate(async () => {
  const al = await import("/src/lib/actressAlias.ts");
  const jm = await import("/src/lib/javMeta.tsx");
  const sato = { name: "Sato Shiori", romaji: "Sato Shiori", kunrei: "Sato Siori", kanji: "佐藤しおり", aliases: [] };
  const old = { name: "Aoi Rena", romaji: "Aoi Rena", kanji: "", aliases: [] };
  al.setAliasMeta({ s1: { movieId: "s1", actresses: [sato] }, s2: { movieId: "s2", actresses: [old] } });
  const r = {};
  jm.setRomajiStyle("hepburn");
  r.hep = jm.actressLabel(sato, "romaji");
  jm.setRomajiStyle("kunrei");
  r.kun = jm.actressLabel(sato, "romaji");
  r.both = jm.actressLabel(sato, "both");
  r.noField = jm.actressLabel(old, "romaji");
  r.sameGroup = al.aliasKey("Sato Siori") === al.aliasKey("Sato Shiori");
  jm.setRomajiStyle(undefined);
  r.back = jm.actressLabel(sato, "romaji");
  return r;
});
check("ตัวสะกด เฮปเบิร์นตั้งต้นขึ้น Sato Shiori", spell.hep === "Sato Shiori", spell.hep);
check("ตัวสะกด คุนเรขึ้น Sato Siori", spell.kun === "Sato Siori", spell.kun);
check("ตัวสะกด แบบทั้งคู่ใช้คุนเรคู่คันจิ", spell.both === "Sato Siori · 佐藤しおり", spell.both);
check("ตัวสะกด เรื่องเก่าที่ไม่มีช่องคุนเรใช้เฮปเบิร์น", spell.noField === "Aoi Rena", spell.noField);
check("ตัวสะกด คุนเรกับเฮปเบิร์นเป็นคนเดียวกัน นักแสดงที่ชอบยังจับคู่ได้หลังสลับ", spell.sameGroup, spell.sameGroup);
check("ตัวสะกด ค่าว่างกลับเป็นเฮปเบิร์น", spell.back === "Sato Shiori", spell.back);
await p.evaluate(async (meta) => {
  const al = await import("/src/lib/actressAlias.ts");
  al.setAliasMeta(meta);
  al.setActressAliases({});
}, META);

// ---------------------------------------------------------------- ชื่อสลับนามสกุลกับชื่อต้น (BUGS ข้อ 518)
const swap = await p.evaluate(async () => {
  const al = await import("/src/lib/actressAlias.ts");
  const A = (romaji, kanji = "") => ({ name: romaji, romaji, kanji, aliases: [] });
  al.setActressAliases({});
  al.setAliasNoMerge([]);
  al.setAliasMeta({
    w1: { movieId: "w1", actresses: [A("Aoi Rena", "葵れな")] },
    w2: { movieId: "w2", actresses: [A("Rena Aoi")] },
    w3: { movieId: "w3", actresses: [A("Mio Kana", "美緒")] },
    w4: { movieId: "w4", actresses: [A("Kana Mio", "佳奈")] },
    w5: { movieId: "w5", actresses: [A("Rin")] },
  });
  const r = {};
  r.merged = al.aliasKey("Aoi Rena") === al.aliasKey("Rena Aoi");
  r.kanjiApart = al.aliasKey("Mio Kana") !== al.aliasKey("Kana Mio");
  r.list = al.swappedNames().map((g) => g.key);
  al.setAliasNoMerge(["aoi rena"]);
  r.split = al.aliasKey("Aoi Rena") !== al.aliasKey("Rena Aoi");
  r.listAfter = al.swappedNames().length;
  r.oneWord = al.swapKey("Rin") === "" && al.swapKey("葵 れな") === "";
  al.setAliasNoMerge([]);
  return r;
});
check("ชื่อสลับ Aoi Rena กับ Rena Aoi รวมเป็นคนเดียว", swap.merged, swap);
check("ชื่อสลับที่ชื่อญี่ปุ่นต่างกัน (美緒 กับ 佳奈) ไม่รวม", swap.kanjiApart, swap);
check("รายการชื่อสลับในหน้าตั้งค่ามีคู่ aoi rena คู่เดียว", JSON.stringify(swap.list) === JSON.stringify(["aoi rena"]), swap.list);
check("สั่งแยกแล้วแยกเป็นคนละคน และหายจากรายการ", swap.split && swap.listAfter === 0, swap);
check("ชื่อคำเดียวกับชื่อญี่ปุ่นไม่ใช้กุญแจสลับ", swap.oneWord, swap);
await p.evaluate(async (meta) => {
  const al = await import("/src/lib/actressAlias.ts");
  al.setAliasMeta(meta);
  al.setActressAliases({});
}, META);

export {
  spawn,
  createRequire,
  BASE,
  URL,
  up,
  vite,
  chromium,
  act,
  META,
  results,
  check,
  b,
  p,
  errs,
  logic,
  spell,
  swap,
};
