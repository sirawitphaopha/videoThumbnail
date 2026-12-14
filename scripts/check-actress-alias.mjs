// นักแสดงคนเดียวหลายชื่อ (BUGS ข้อ 395 · 433.2 · ตัวรวมชื่อ src/lib/actressAlias.ts · เขียน 12 ธ.ค. 2569)
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ต้องเปิดโปรแกรม ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// ข้อมูลตัวอย่าง หนังผู้ใหญ่ 3 เรื่อง คนเดียวกันสามชื่อ
//   NHDTC-272  JavLibrary บอกชื่อ Kurimiya Futaba พร้อมชื่ออื่น Mochino Yogi กับ Shitara Yuuhi
//   OLD-001    ชื่อเก่า Mochino Yogi (เว็บไม่บอกชื่ออื่น)
//   NEW-002    ชื่อ Hanasaki Rin คนละคน ผูกด้วยมือในข้อตรวจท้าย
// นักแสดงที่ชอบกดไว้ทั้ง Kurimiya Futaba และ Mochino Yogi ต้องเหลือการ์ดเดียว
// node scripts/check-actress-alias.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420", URL = `${BASE}/docs/mockups/theme-live-app.html`;
const up = async () => { try { return (await fetch(URL)).ok; } catch { return false; } };
let vite = null;
if (!(await up())) {
  vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");

const act = (name, aliases = []) => ({ name, romaji: name, kanji: "", aliases });
const META = {
  av1: { movieId: "av1", code: "NHDTC-272", titleOrig: "Train", titleEn: "", releaseDate: "", studio: "Natural High", label: "", series: "", director: "", actresses: [act("Mizuki Mei"), act("Kurimiya Futaba", ["Mochino Yogi", "Shitara Yuuhi"])], tags: [], coverUrl: "", source: "JavLibrary", updatedAt: "1" },
  av2: { movieId: "av2", code: "OLD-001", titleOrig: "Old", titleEn: "", releaseDate: "", studio: "Old Studio", label: "", series: "", director: "", actresses: [act("Mochino Yogi")], tags: [], coverUrl: "", source: "r18.dev", updatedAt: "1" },
  av3: { movieId: "av3", code: "NEW-002", titleOrig: "New", titleEn: "", releaseDate: "", studio: "New Studio", label: "", series: "", director: "", actresses: [act("Hanasaki Rin")], tags: [], coverUrl: "", source: "r18.dev", updatedAt: "1" },
};

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((meta) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  (window.__fxOver ??= {});
  window.__aliasMeta = meta;
  window.__setCalls = [];
  // คำตอบเดิมของระบบจำลอง (แบบ check-audit161) ปิด __fxOver ชั่วคราวตอนเรียก
  window.__fxOverBase = new Proxy({}, { get: (_, c) => (x) => { const o = window.__fxOver; window.__fxOver = undefined; const r = window.__TAURI_INTERNALS__.invoke(c, x); window.__fxOver = o; return r; } });
  window.__fxOver.jav_meta_list = new AF("a", "return Object.values(window.__aliasMeta);");
  window.__fxOver.get_library = new AF("a", `
    const r = await window.__fxOverBase.get_library(a);
    const base = r.movies[0];
    const mk = (id, code) => ({ ...structuredClone(base), id, name: code, path: "D:\\\\AV\\\\" + code + ".mkv", root: "D:\\\\AV" });
    return { ...r, movies: [...r.movies, mk("av1", "NHDTC-272"), mk("av2", "OLD-001"), mk("av3", "NEW-002")], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: 3, error: null }] };`);
  window.__fxOver.get_settings = new AF("a", `
    const r = await window.__fxOverBase.get_settings(a);
    Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javFavActresses: ["Kurimiya Futaba", "Mochino Yogi"], javNameMode: "romaji", javActressAliases: {} });
    window.__S = r.settings;
    return r;`);
  // ค่าตั้งชุดเดียวกับที่ get_settings ส่ง (ตัวเดิมของระบบจำลองคืนชุดตั้งต้นซึ่งไม่มีโฟลเดอร์หนังผู้ใหญ่)
  window.__fxOver.set_settings = new AF("a", "window.__setCalls.push(a.patch); Object.assign(window.__S, a.patch); return window.__S;");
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
  r.sameGroup = m.aliasKey("Mochino Yogi") === m.aliasKey("Kurimiya Futaba") && m.aliasKey("shitara yuuhi") === m.aliasKey("Kurimiya Futaba");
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
check("ตรรกะ ชื่ออื่นจากเว็บสองชื่อ ไม่ใช่ชื่อที่ตั้งเอง", JSON.stringify(logic.aliasesWeb) === JSON.stringify([{ name: "Mochino Yogi", manual: false }, { name: "Shitara Yuuhi", manual: false }]), logic.aliasesWeb);
check("ตรรกะ คนที่ไม่ได้ผูกยังแยกกัน (Hanasaki Rin)", logic.rinApart, logic.rinApart);
check("ตรรกะ ผูกด้วยมือแล้วรวมกลุ่ม และชื่อที่ตั้งเองติดป้ายตั้งเอง", logic.rinJoined && logic.aliasesBoth.some((x) => x.name === "Hanasaki Rin" && x.manual), logic.aliasesBoth);
check("ตรรกะ ชื่อหลักที่ตั้งเองชนะชื่อหลักจากเว็บ", logic.manualWins === "Hanasaki Rin", logic.manualWins);
check("ตรรกะ เพิ่มชื่ออื่นไม่ซ้ำ ไม่ผูกชื่อกับตัวเอง และเอาออกแล้วแถวที่ว่างหายไป", JSON.stringify(logic.addRemove) === JSON.stringify(['{"A":["B"]}', '{"a":["B"]}', "{}", '{"A":["C"]}', "{}"]), logic.addRemove);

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
await p.evaluate(async (meta) => { const al = await import("/src/lib/actressAlias.ts"); al.setAliasMeta(meta); al.setActressAliases({}); }, META);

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
await p.evaluate(async (meta) => { const al = await import("/src/lib/actressAlias.ts"); al.setAliasMeta(meta); al.setActressAliases({}); }, META);

// ---------------------------------------------------------------- หน้านักแสดงที่ชอบ
await p.evaluate(() => { const b = [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "นักแสดงที่ชอบ"); if (!b) throw new Error("ไม่เจอเมนูนักแสดงที่ชอบ"); b.click(); });
await p.waitForSelector("[data-jav-actresses]", { timeout: 8000 }).catch(() => {});
const cards = await p.evaluate(() => [...document.querySelectorAll("[data-jav-actresses-fav] .javact-card")].map((c) => ({ name: c.querySelector(".javact-name")?.textContent, info: c.querySelector(".javact-info .small")?.textContent })));
check("หน้านักแสดงที่ชอบ กดหัวใจไว้สองชื่อของคนเดียวกัน เหลือการ์ดเดียวชื่อ Kurimiya Futaba", cards.length === 1 && cards[0].name === "Kurimiya Futaba", cards);
const counts = await p.evaluate(() => ({
  head: document.querySelector("[data-shelfttl]")?.textContent ?? "",
  badge: [...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "นักแสดงที่ชอบ")?.textContent ?? "",
}));
check("หัวหน้ากับป้ายตัวเลขเมนูซ้ายนับคนเดียว (1) ไม่ใช่สองชื่อ", counts.head.includes("นักแสดงที่ชอบ (1)") && /\D1$/.test(counts.badge.trim()), counts);
check("การ์ดนับหนังทั้งสองชื่อ 2 เรื่อง สองค่าย", cards.length === 1 && /^2 เรื่อง/.test(cards[0].info ?? "") && cards[0].info.includes("Natural High") && cards[0].info.includes("Old Studio"), cards);
// นักแสดงอื่นในคลังที่ยังไม่กดหัวใจ ขึ้นกลุ่มของตัวเองพร้อมหัวใจเปล่า (BUGS ข้อ 583.6)
const others = await p.evaluate(() => [...document.querySelectorAll("[data-jav-actresses-others] .javact-card")].map((c) => ({ name: c.querySelector(".javact-name")?.textContent, heart: c.querySelector("[data-jav-act-heart]")?.getAttribute("data-jav-act-heart") })));
check("นักแสดงอื่นในคลังขึ้นกลุ่มแยก ไม่ซ้ำกับที่ชอบ หัวใจเปล่า", others.length >= 1 && others.every((o) => o.heart === "off" && o.name !== "Kurimiya Futaba"), others);

// ค้นด้วยชื่อเก่าก็เจอการ์ด
const search = async (q) => { await p.fill("input[aria-label='ค้นหานักแสดงที่ชอบ']", q); await p.waitForTimeout(250); return p.evaluate(() => document.querySelectorAll("[data-jav-actresses-fav] .javact-card").length); };
const byOld = await search("shitara");
check("ค้นด้วยชื่ออื่นที่เว็บบอก (shitara) ก็เจอการ์ด", byOld === 1, byOld);
// ค้นแบบมองเสียง (BUGS ข้อ 522) ตัวสะกดคุนเร สลับนามสกุลกับชื่อ และพิมพ์ผิดนิดหน่อยก็เจอ
const byKun = await search("Kurimiya Hutaba");
check("ค้นด้วยตัวสะกดคุนเร (Kurimiya Hutaba) เจอการ์ด Kurimiya Futaba", byKun === 1, byKun);
const bySwap = await search("Futaba Kurimiya");
check("ค้นสลับชื่อกับนามสกุล (Futaba Kurimiya) เจอการ์ด", bySwap === 1, bySwap);
const byTypo = await search("Kurimyia");
check("ค้นพิมพ์ผิดนิดหน่อย (Kurimyia) เจอการ์ด", byTypo === 1, byTypo);
const byNone = await search("Tanaka");
check("ค้นชื่อที่ไม่มี (Tanaka) ไม่เจอการ์ด", byNone === 0, byNone);
await search("");

// ตัวยุบเสียงกับชุดตัวอย่างกลาง src/lib/phoneticCases.json ชุดเดียวกับเทส Rust (BUGS ข้อ 522)
const ph = await p.evaluate(async () => {
  const m = await import("/src/lib/phonetic.ts");
  const cases = await (await fetch("/src/lib/phoneticCases.json")).json();
  const bad = [];
  for (const [a, b, same] of cases.strict) if ((m.soundKey(a) === m.soundKey(b)) !== same) bad.push(`strict ${a} ${b} ได้ ${m.soundKey(a)} กับ ${m.soundKey(b)}`);
  for (const [a, b, same] of cases.search) if ((m.soundKey(a, true) === m.soundKey(b, true)) !== same) bad.push(`search ${a} ${b} ได้ ${m.soundKey(a, true)} กับ ${m.soundKey(b, true)}`);
  for (const [q, n, ok] of cases.swap) if ((m.soundMatch(q, n) === 2) !== ok) bad.push(`swap ${q} ${n} ได้ ${m.soundMatch(q, n)}`);
  for (const [q, n, ok] of cases.fuzzy) if ((ok ? m.soundMatch(q, n) === 1 : m.soundMatch(q, n) === 0) === false) bad.push(`fuzzy ${q} ${n} ได้ ${m.soundMatch(q, n)}`);
  const strictKeepsDouble = m.soundKey("Hattori") !== m.soundKey("Hatori");
  return { n: cases.strict.length + cases.search.length + cases.swap.length + cases.fuzzy.length, bad, strictKeepsDouble };
});
check(`ตัวยุบเสียงผ่านชุดตัวอย่างกลางครบ ${ph.n} คู่`, ph.bad.length === 0, ph.bad);
check("โหมดเข้ม (ตัวรวมคนเดียวกัน) ไม่ยุบพยัญชนะซ้ำ Hattori กับ Hatori ไม่เท่ากัน", ph.strictKeepsDouble, ph);

if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/395-การ์ดเดียวสองชื่อ.png`, clip: { x: 0, y: 0, width: 760, height: 560 } });

// แผงข้อมูลนักแสดง
await p.evaluate(() => document.querySelector("[data-jav-actresses-fav] .javact-card")?.click());
await p.waitForSelector("[data-jav-actress-detail]", { timeout: 5000 }).catch(() => {});
const det = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]");
  return {
    rows: [...(d?.querySelectorAll(".javact-mcode") ?? [])].map((e) => e.textContent),
    chips: [...(d?.querySelectorAll(".javact-alias-chip") ?? [])].map((e) => ({ t: e.firstChild?.textContent, manual: e.hasAttribute("data-alias-manual"), src: e.querySelector(".javact-alias-src")?.textContent ?? null })),
    head: d?.querySelector(".javact-alias-h")?.textContent,
    gridCodes: [...document.querySelectorAll(".shelfwrap .book, .shelfwrap [data-movie-id]")].length,
    crops: document.querySelectorAll(".dialog, [role=dialog]").length,
  };
});
check("แผงขวาลิสต์หนังสองชื่อ NHDTC-272 กับ OLD-001 ไม่มี NEW-002", JSON.stringify([...det.rows].sort()) === JSON.stringify(["NHDTC-272", "OLD-001"]), det.rows);
check("แผงขวาหัวข้อชื่ออื่น (2) ชิปสองชื่อติดป้าย จากเว็บ", det.head?.includes("(2)") && det.chips.length === 2 && det.chips.every((c) => !c.manual && c.src === "จากเว็บ"), det);
check("หน้าต่างครอปรูปไม่เปิดซ้อนเอง (เดิมวางซ้ำทุกการ์ด)", det.crops === 0, det.crops);

if (process.env.SHOTS) {
  const d = await p.$("[data-jav-actress-detail]");
  await d?.screenshot({ path: `${process.env.SHOTS}/395-แผงนักแสดงชื่ออื่น.png` });
}

// ผูกชื่อด้วยมือ Hanasaki Rin
await p.fill("[data-jav-alias] input", "Hanasaki Rin");
await p.evaluate(() => [...document.querySelectorAll("[data-jav-alias] button")].find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น")?.click());
await p.waitForTimeout(500);
const after = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]");
  return {
    patch: window.__setCalls.at(-1),
    rows: [...(d?.querySelectorAll(".javact-mcode") ?? [])].map((e) => e.textContent).sort(),
    chips: [...(d?.querySelectorAll(".javact-alias-chip") ?? [])].map((e) => ({ t: e.firstChild?.textContent, manual: e.hasAttribute("data-alias-manual"), x: !!e.querySelector(".javact-alias-x") })),
    input: d?.querySelector("[data-jav-alias] input")?.value,
  };
});
check("กดเพิ่มชื่ออื่น บันทึกค่าตั้ง javActressAliases ชื่อหลัก Kurimiya Futaba", JSON.stringify(after.patch) === JSON.stringify({ javActressAliases: { "Kurimiya Futaba": ["Hanasaki Rin"] } }), after.patch);
check("ผูกแล้วแผงขวาได้หนังสามเรื่อง ช่องพิมพ์ว่าง", JSON.stringify(after.rows) === JSON.stringify(["NEW-002", "NHDTC-272", "OLD-001"]) && after.input === "", after);
check("ชื่อที่ตั้งเองมีปุ่มกากบาท ชื่อจากเว็บไม่มี", after.chips.some((c) => c.t === "Hanasaki Rin" && c.manual && c.x) && after.chips.filter((c) => !c.manual).every((c) => !c.x), after.chips);

// เอาออก
await p.evaluate(() => document.querySelector("[data-jav-alias] [data-alias-manual] .javact-alias-x")?.click());
await p.waitForTimeout(500);
const removed = await p.evaluate(() => ({ patch: window.__setCalls.at(-1), rows: [...document.querySelectorAll("[data-jav-actress-detail] .javact-mcode")].map((e) => e.textContent).sort() }));
check("กดกากบาท เอาชื่อที่ตั้งเองออก ค่าตั้งว่าง หนังกลับเหลือสองเรื่อง", JSON.stringify(removed.patch) === JSON.stringify({ javActressAliases: {} }) && removed.rows.length === 2, removed);

// ปุ่มเพิ่มตอนช่องว่าง จางและบอกเหตุผล
const empty = await p.evaluate(() => { const bt = [...document.querySelectorAll("[data-jav-alias] button")].find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น"); return { dis: bt?.getAttribute("aria-disabled"), title: bt?.title, cls: bt?.className }; });
check("ช่องว่าง ปุ่มเพิ่มชื่ออื่นจางพร้อมบอกเหตุผล", empty.dis === "true" && empty.title === "พิมพ์ชื่ออื่นก่อน" && empty.cls.includes("btn-wait"), empty);

// แถวช่องพิมพ์กับปุ่มสูงเท่ากัน ไม่ล้นแผง
const geo = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]").getBoundingClientRect();
  // วัดกรอบที่ตาเห็น ช่องพิมพ์เป็น ThaiInput ช่องพิมพ์จริงอยู่ข้างในกรอบ (BUGS ข้อ 495.1)
  const i = (document.querySelector("[data-jav-alias] .javact-alias-add .inp") ?? document.querySelector("[data-jav-alias] input")).getBoundingClientRect(), bt = [...document.querySelectorAll("[data-jav-alias] button")].find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น").getBoundingClientRect();
  return { ih: Math.round(i.height), bh: Math.round(bt.height), right: Math.round(bt.right), dright: Math.round(d.right), top: Math.round(i.top - bt.top) };
});
check("ช่องพิมพ์กับปุ่มสูงเท่ากันแถวเดียวกัน ไม่ล้นขอบแผงขวา", geo.ih === geo.bh && Math.abs(geo.top) <= 1 && geo.right <= geo.dright, geo);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);

await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
