// ต้นแบบข้อ 931.2 แปลงชื่อนักแสดงทุกคนจากคำอ่านคานะของ FANZA ด้วยตัวแปลงของโปรแกรม (src/lib/kana.ts)
// ① ชื่อเก่าในวงเล็บ 天然美月（天然かのん）แยกเป็นชื่อหลักกับชื่ออื่น ทั้งคันจิและคานะ
// ② แบ่งนามสกุลกับชื่อต้น ใช้ชื่อเว้นวรรคจากเว็บอื่นเป็นตัวบอกจุดแบ่ง (r18.dev JavLibrary ทั้งชื่อหลักและชื่ออื่น) แบ่งไม่ได้จดไว้
// ③ เทียบกับอักษรโรมันที่แต่ละเว็บเขียน บอกว่าเว็บไหนเขียนต่าง
// node scripts/proto-720-names.mjs <โฟลเดอร์ต้นแบบ> · เขียน ชื่อนักแสดง.json กับ ชื่อนักแสดง.md
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { guessSurnames, loadJavinizer } from "./lib/proto-720-names-jv.mjs";
import { englishReading, kanaToHepburn, latinName, looseRomaji, nameReading } from "../src/lib/kana.ts";

const dir = process.argv[2];
// รุ่นของตัวแปลง (BUGS ข้อ 943.2 943.3) 1 แบบเดิม · 2 แก้ 5 ข้อของข้อ 943.1
// 3 รุ่น 2 ต่อคลังชื่อของ Javinizer (คำใบ้เสริม ตัวยืนยัน และนามสกุลคานะ) กับนามสกุลที่เรียนจากคลังเอง
const VER = Number(process.argv[3] ?? 3);
// ตารางชื่อนักแสดงของ Javinizer อยู่ scripts/lib/proto-720-names-jv.mjs
const jvRows = VER >= 3 ? loadJavinizer() : [];
const jvBy = new Map();
for (const r of jvRows)
  if (r.jp && r.full.includes(" ")) for (const k of [r.jp, hiraOf(r.jp)]) if (!jvBy.has(k)) jvBy.set(k, r.full);
function hiraOf(s) {
  return s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
/** ชื่อเต็มของ Javinizer ที่ตรงคันจิหรือคานะ */
const jvName = (kanji, kana) => jvBy.get(kanji) ?? jvBy.get(hiraOf(kana.replace(/\s+/g, ""))) ?? "";
// ที่เก็บสองแบบ ต้นแบบ 10 เรื่องเป็น ข้อมูล/<รหัส>/<เว็บ>.json · ทั้งคลังเป็น ข้อมูล/<เว็บ>.jsonl เรื่องละบรรทัด (BUGS ข้อ 931.5 943)
const SITES = ["FANZA", "r18.dev", "JavLibrary", "libredmm", "Jav321"];
const lines = Object.fromEntries(
  SITES.map((s) => [s, join(dir, "ข้อมูล", `${s}.jsonl`)])
    .filter(([, f]) => existsSync(f))
    .map(([s, f]) => [
      s,
      new Map(
        readFileSync(f, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l))
          .map((m) => [m.code, m]),
      ),
    ]),
);
const jsonl = Object.keys(lines).length > 0;
const read = (code, site) => {
  if (jsonl) return lines[site]?.get(code) ?? null;
  const f = join(dir, "ข้อมูล", code, `${site}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
const codes = jsonl
  ? [...new Set(Object.values(lines).flatMap((m) => [...m.keys()]))].sort()
  : readdirSync(join(dir, "ข้อมูล")).sort();
/** 天然美月（天然かのん） → ชื่อหลัก กับรายการชื่อในวงเล็บ */
const parts = (s) => {
  const m = String(s ?? "").match(/^(.*?)[（(]([^）)]*)[）)]\s*$/);
  return m
    ? {
        main: m[1].trim(),
        olds: m[2]
          .split(/[、,]/)
          .map((x) => x.trim())
          .filter(Boolean),
      }
    : { main: String(s ?? "").trim(), olds: [] };
};
const cap = (w) => w.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
const hira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** แบ่งจากคันจิ ชื่อที่ลงท้ายด้วยคานะ 森沢かな กับ もりさわかな → Morisawa Kana · คืน "" ถ้าแบ่งแบบนี้ไม่ได้ */
const byKanji = (kanji, kana) => {
  const tail = kanji.match(/[\u3041-\u3096\u30a1-\u30fa\u30fcー]+$/)?.[0];
  if (!tail || tail.length === kanji.length) return "";
  const k = hira(kana.replace(/\s+/g, "")),
    t = hira(tail);
  if (!k.endsWith(t) || k.length === t.length) return "";
  const kj = VER >= 2 ? kanji : "";
  return `${cap(kanaToHepburn(k.slice(0, -t.length), kj))} ${cap(kanaToHepburn(t, kj))}`;
};
/** ชื่อเดียวกันไหม ไม่สนลำดับนามสกุลกับชื่อต้น ไม่สนเสียงยาว ii กับ i (r18.dev เขียน Ioka แทน Iioka) */
const sameName = (a, b) => {
  const w = (s) =>
    s
      .split(/\s+/)
      .map((x) => looseRomaji(x).replace(/ii/g, "i"))
      .sort()
      .join(" ");
  return w(a) === w(b);
};
/** ลำดับวิธีแบ่ง ① ชื่อเว้นวรรคจากเว็บอื่น ② คันจิลงท้ายคานะ ③ แบ่งไม่ได้ ติดกันทั้งชื่อ */
const readName = (kanji, kana, hints) => {
  const latin = VER >= 2 ? latinName(kanji) : "";
  if (latin) return { romaji: latin, how: "ชื่อตัวอังกฤษ" };
  const viaHint = VER >= 2 ? nameReading(kana, kanji, hints) : englishReading(kana, ...hints);
  if (/\s/.test(viaHint)) return { romaji: viaHint, how: "ชื่อจากเว็บอื่น" };
  const viaKanji = byKanji(kanji, kana);
  if (viaKanji) return { romaji: viaKanji, how: "คันจิลงท้ายคานะ" };
  return { romaji: cap(kanaToHepburn(kana, VER >= 2 ? kanji : "")), how: "" };
};
/** ชื่อโรมันในวงเล็บที่ r18.dev ต่อท้าย "Himari Kinoshita (Himari Hanazawa)" แยกเป็นชื่อแยก (รุ่น 2) */
const splitParen = (n) =>
  VER >= 2
    ? String(n)
        .split(/[()（）]/)
        .map((x) => x.trim())
        .filter(Boolean)
    : [n];
/** ชื่อในวงเล็บที่ไม่มีคานะ หาชื่อโรมันสองคำจากเว็บอื่นที่ชื่อต้นตรงกับคานะท้ายของคันจิ 日向なつ → Hinata Natsu (รุ่น 2) */
const oldFromHints = (oldKanji, hints, mainRomaji) => {
  const tail = oldKanji.match(/[\u3041-\u3096\u30a1-\u30fa\u30fcー]+$/)?.[0];
  if (!tail) return "";
  const t = looseRomaji(kanaToHepburn(tail));
  const hit = hints.find((h) => {
    const w = h.trim().split(/\s+/);
    return w.length === 2 && w.some((x) => looseRomaji(x) === t) && !sameName(h, mainRomaji);
  });
  if (!hit) return "";
  const w = hit
    .trim()
    .split(/\s+/)
    .map((x) => cap(x.toLowerCase()));
  return looseRomaji(w[1]) === t ? `${w[0]} ${w[1]}` : `${w[1]} ${w[0]}`;
};
/** คำใบ้ (ชื่อจากเว็บอื่นที่เป็นคนเดียวกัน) ของนักแสดงหนึ่งคนในเรื่องหนึ่ง */
const collect = (a, k, kana, others) => {
  const hints = [],
    written = {},
    claimed = [];
  for (const [site, m] of others)
    for (const x of m.actresses) {
      const same =
        (x.kanji && parts(x.kanji).main === k.main) ||
        (x.kanji && x.kanji === (a.kanji || a.name)) ||
        (VER >= 2 && x.kanji && k.olds.includes(parts(x.kanji).main)) ||
        (x.romaji && looseRomaji(splitParen(x.romaji)[0]) === looseRomaji(kanaToHepburn(kana.main)));
      if (!same) continue;
      claimed.push(x);
      if (x.romaji) {
        hints.push(...splitParen(x.romaji));
        written[site] = x.romaji;
      }
      hints.push(...(x.aliases ?? []));
    }
  return { hints, written, claimed };
};
const sourceOf = (code) => ["FANZA", "r18.dev"].find((s) => read(code, s)?.actresses?.some((a) => a.kana));
const othersOf = (code, src) =>
  SITES.filter((s) => s !== src)
    .map((s) => [s, read(code, s)])
    .filter(([, m]) => m);
// รุ่น 2 รวมคำใบ้ของคนเดียวกันจากทุกเรื่องก่อนแปลง 芦名未帆 จะได้แบ่งเหมือนกันทุกเรื่อง
const pool = new Map();
if (VER >= 2)
  for (const code of codes) {
    const src = sourceOf(code);
    if (!src) continue;
    const others = othersOf(code, src);
    for (const a of read(code, src).actresses) {
      const k = parts(a.kanji || a.name),
        kana = parts(a.kana);
      const key = `${k.main}|${kana.main}`;
      pool.set(key, [...(pool.get(key) ?? []), ...collect(a, k, kana, others).hints]);
    }
  }

const people = [],
  extras = [];
const noKana = [];
for (const code of codes) {
  // FANZA เป็นหลัก ไม่มีเรื่องนี้แล้ว (ถูกถอดจากร้าน) ใช้ r18.dev ที่มีคำอ่านคานะเหมือนกัน
  const src = sourceOf(code);
  if (!src) {
    const any = SITES.map((s) => read(code, s)).find((m) => m?.actresses?.length);
    if (any) noKana.push(code);
    continue;
  }
  const fz = read(code, src);
  const claimed = new Set();
  const others = othersOf(code, src);
  for (const a of fz.actresses) {
    const k = parts(a.kanji || a.name),
      kana = parts(a.kana);
    // ชื่อเว้นวรรคจากเว็บอื่นที่เป็นคนเดียวกัน ใช้บอกจุดแบ่ง · รุ่น 2 ต่อด้วยคำใบ้จากเรื่องอื่นของคนเดียวกัน
    const got = collect(a, k, kana, others);
    for (const x of got.claimed) claimed.add(x);
    const written = got.written;
    const jv = VER >= 3 ? jvName(k.main, kana.main) : "";
    const hints = [...got.hints, ...(pool.get(`${k.main}|${kana.main}`) ?? []), ...(jv ? [jv] : [])];
    const { romaji, how } = readName(k.main, kana.main, hints);
    const split = Boolean(how);
    const olds = k.olds.map((o, i) => ({
      kanji: o,
      kana: kana.olds[i] ?? "",
      ...(kana.olds[i]
        ? readName(o, kana.olds[i], hints)
        : VER >= 2 && oldFromHints(o, hints, romaji)
          ? { romaji: oldFromHints(o, hints, romaji), how: "ชื่อจากเว็บอื่น" }
          : { romaji: "", how: "" }),
    }));
    // รอบสอง เทียบด้วยอักษรโรมันที่ได้ ชื่อในวงเล็บ หรือชื่อต้นตรงกัน จับ JavLibrary ที่ใส่อักษรโรมันในช่องคันจิ
    const given = romaji.split(" ").pop() ?? "";
    for (const [site, m] of others)
      for (const x of m.actresses) {
        const names = [x.romaji, x.kanji, x.name, ...(x.aliases ?? [])].filter((n) => n && /[a-z]/i.test(n));
        const hit = names.some(
          (n) =>
            sameName(n, romaji) ||
            olds.some((o) => o.romaji && sameName(n, o.romaji)) ||
            looseRomaji(n.split(/\s+/).pop() ?? "") === looseRomaji(given),
        );
        if (!hit) continue;
        claimed.add(x);
        if (!written[site] && (x.romaji || /[a-z]/i.test(x.kanji ?? ""))) written[site] = x.romaji || x.kanji;
      }
    // เว็บอื่นเขียนต่าง · แยกว่าเขียนเป็นชื่อในวงเล็บ (ชื่อเก่า) หรือสะกดต่าง
    const isOld = (w) => olds.some((o) => o.romaji && sameName(o.romaji, w));
    const diff = Object.entries(written)
      .filter(([, w]) => !sameName(splitParen(w)[0], romaji) || (!/\s/.test(w) && !latinName(splitParen(w)[0])))
      .map(([s, w]) => `${s} เขียน ${w}${isOld(w) ? " (ชื่อในวงเล็บ)" : !/\s/.test(w) ? " (ติดกัน)" : ""}`);
    // แบบรายงานตรวจทานข้อ 11 เสียงเดียวกันแต่สะกดเสียงยาวต่าง (Ohashi กับ Oohashi · Sato กับ Satō) ตัวเทียบตรงตัวจะเห็นเป็นสองคน
    const longVowel = Object.entries(written)
      .filter(([, w]) => /\s/.test(w) && sameName(w, romaji))
      .filter(([, w]) => {
        const flat = (s) => s.toLowerCase().split(/\s+/).sort().join(" ");
        return flat(w) !== flat(romaji);
      })
      .map(([s, w]) => `${s} เขียน ${w}`);
    const agree = Object.entries(written)
      .filter(([, w]) => sameName(splitParen(w)[0], romaji))
      .map(([s]) => s);
    if (jv && !latinName(k.main))
      (sameName(jv, romaji) ? agree : diff).push(sameName(jv, romaji) ? "Javinizer" : `Javinizer เขียน ${jv}`);
    people.push({
      code,
      src,
      kanji: k.main,
      kana: kana.main,
      romaji,
      how,
      split,
      olds,
      written,
      diff,
      longVowel,
      agree,
    });
  }
  for (const [site, m] of others)
    for (const x of m.actresses)
      if (!claimed.has(x)) extras.push({ code, site, name: [x.kanji, x.romaji].filter(Boolean).join(" / ") });
}

if (VER >= 3) guessSurnames(people, jvRows);

// ---------------------------------------------------------------- รวมเป็นรายคน (BUGS ข้อ 943)
const byPerson = new Map();
for (const p of people) {
  const key = `${p.kanji}|${p.kana}`;
  const q = byPerson.get(key) ?? {
    kanji: p.kanji,
    kana: p.kana,
    codes: [],
    romajis: new Set(),
    hows: new Set(),
    olds: new Map(),
    diff: new Set(),
    longVowel: new Set(),
    agree: new Set(),
    written: new Set(),
  };
  q.codes.push(p.code);
  q.romajis.add(p.romaji);
  q.hows.add(p.how || "แบ่งไม่ได้");
  for (const o of p.olds) q.olds.set(o.kanji, o.romaji);
  for (const d of p.diff) q.diff.add(d);
  for (const d of p.longVowel) q.longVowel.add(d);
  for (const x of p.agree) q.agree.add(x);
  for (const w of Object.values(p.written)) q.written.add(splitParen(w)[0]);
  byPerson.set(key, q);
}
// ---------------------------------------------------------------- ป้ายความมั่นใจรายคน แบบเครตตัดปก (BUGS ข้อ 943.3)
// มั่นใจ = ชื่อตัวอังกฤษ หรือแบ่งได้และมีเว็บอื่นเขียนตรงเสียง ไม่มีเว็บไหนเขียนเป็นชื่ออื่น · ชื่อเดียวที่ทุกเว็บก็เขียนคำเดียว
// ต้องตรวจสอบ = แบ่งได้แต่มีเว็บเขียนเป็นชื่ออื่น หรือไม่มีเว็บไหนยืนยัน หรือได้นามสกุลจากคลัง
// ไม่มั่นใจ = แบ่งนามสกุลไม่ได้ · หรือไม่มีคำอ่านคานะเลย (ต้องกรอกเอง)
const levelOf = (q) => {
  const romaji = [...q.romajis][0] ?? "";
  // เขียนชื่อในวงเล็บ หรือเขียนเสียงเดียวกันแต่ติดกัน ไม่นับว่าขัดกัน
  // Javinizer เขียนต่างแต่มีเว็บอื่นยืนยันแล้ว ไม่นับ ตาราง Javinizer เองผิดบ้าง (Askura · ชื่อเก่า) (BUGS ข้อ 943.4)
  const siteAgree = [...q.agree].some((s) => s !== "Javinizer");
  const realDiff = [...q.diff].filter(
    (d) => !d.includes("(ชื่อในวงเล็บ)") && !d.includes("(ติดกัน)") && !(siteAgree && d.startsWith("Javinizer")),
  );
  const agree = q.agree.size > 0;
  if (q.hows.has("ชื่อตัวอังกฤษ")) return ["มั่นใจ", "ชื่อตัวอังกฤษที่เขาใช้อยู่แล้ว"];
  if (!/\s/.test(romaji)) {
    // ชื่อเดียวจริงสั้น (らんか さちこ ひとみ) · ชื่อยาวกว่า 4 ตัวที่เว็บเขียนติดกันคือเว็บก็แบ่งไม่ได้ ไม่ใช่ชื่อเดียว (今村日那乃)
    const short = [...hira(q.kana.replace(/\s+/g, ""))].length <= 4;
    const single = short && q.written.size > 0 && [...q.written].every((w) => !/\s/.test(w) && sameName(w, romaji));
    return single ? ["มั่นใจ", "ชื่อเดียว ทุกเว็บก็เขียนคำเดียว"] : ["ไม่มั่นใจ", "แบ่งนามสกุลกับชื่อต้นไม่ได้"];
  }
  if (q.hows.has("นามสกุลจากคลัง")) return ["ต้องตรวจสอบ", "นามสกุลเดาจากคนอื่นในคลัง ไม่มีเว็บยืนยัน"];
  const jvHow = [...q.hows].find((h) => h.startsWith("นามสกุลจาก Javinizer"));
  if (jvHow) return ["ต้องตรวจสอบ", `${jvHow} ไม่มีเว็บยืนยัน`];
  if (realDiff.length) return ["ต้องตรวจสอบ", `มีเว็บเขียนต่าง ${realDiff.join(" · ")}`];
  if (!agree) return ["ต้องตรวจสอบ", "ไม่มีเว็บอื่นเขียนชื่อนี้ยืนยัน"];
  return ["มั่นใจ", `ตรงกับ ${[...q.agree].join(" ")}`];
};
const persons = [...byPerson.values()].sort((a, b) => b.codes.length - a.codes.length || a.kana.localeCompare(b.kana));
for (const q of persons) [q.level, q.why] = levelOf(q);
// เรื่องที่ไม่มีคำอ่านคานะ ชื่อจากเว็บอื่นอย่างเดียว ไม่มั่นใจทุกคน ให้กรอกเอง
const noKanaRows = noKana.map((code) => ({
  code,
  names: SITES.map((s) => [s, read(code, s)?.actresses ?? []])
    .filter(([, a]) => a.length)
    .map(([s, a]) => `${s} ${a.map((x) => [x.kanji, x.romaji].filter(Boolean).join(" ")).join(", ")}`),
}));
const LEVELS = ["มั่นใจ", "ต้องตรวจสอบ", "ไม่มั่นใจ"];
const best = (q) => [...q.romajis].sort((a, b) => /\s/.test(b) - /\s/.test(a))[0];
// คันจิเดียวกันแต่คานะต่าง หรือคานะเดียวกันแต่คันจิต่าง อาจเป็นคนเดียวกันเขียนสองแบบ หรือคนละคนชื่อพ้อง
const group = (f) => {
  const m = new Map();
  for (const q of persons) m.set(f(q), [...(m.get(f(q)) ?? []), q]);
  return [...m.values()].filter((g) => g.length > 1);
};
const sameKanji = group((q) => q.kanji);
const sameKana = group((q) => q.kana);
const count = (arr, f) => arr.filter(f).length;
const bySite = (key) => {
  const c = {};
  for (const q of persons) for (const d of q[key]) c[d.split(" ")[0]] = (c[d.split(" ")[0]] ?? 0) + 1;
  return Object.entries(c)
    .map(([s, n]) => `${s} ${n}`)
    .join(" · ");
};

const L = [
  "# ชื่อนักแสดงจากคำอ่านคานะ",
  "",
  `> ตัวแปลงรุ่น ${VER} · BUGS ข้อ 931.2 943 · ตัวแปลงของโปรแกรม src/lib/kana.ts · FANZA เป็นหลัก ไม่มีเรื่องใช้ r18.dev · ชื่อตอนหนังออก อาจไม่ใช่ชื่อปัจจุบัน`,
  "",
  "## สรุป",
  "",
  `- เรื่องที่อ่านได้ ${new Set(people.map((p) => p.code)).size} เรื่อง (ใช้ r18.dev แทน FANZA ${new Set(people.filter((p) => p.src !== "FANZA").map((p) => p.code)).size} เรื่อง) · มีนักแสดงแต่ไม่มีคำอ่านคานะ ${noKana.length} เรื่อง${noKana.length ? ` (${noKana.join(" ")})` : ""}`,
  `- นักแสดง ${people.length} ครั้ง · ${persons.length} คนไม่ซ้ำ · เล่นเรื่องเดียว ${count(persons, (q) => q.codes.length === 1)} คน · มากสุด ${persons[0]?.kanji} ${persons[0]?.codes.length} เรื่อง`,
  `- แบ่งนามสกุลได้ ${count(persons, (q) => /\s/.test(best(q)))} คน (ชื่อจากเว็บอื่น ${count(persons, (q) => q.hows.has("ชื่อจากเว็บอื่น"))} · คันจิลงท้ายคานะ ${count(persons, (q) => !q.hows.has("ชื่อจากเว็บอื่น") && q.hows.has("คันจิลงท้ายคานะ"))}) · แบ่งไม่ได้ ${count(persons, (q) => !/\s/.test(best(q)))} คน`,
  `- คนเดียวกันแปลงได้ต่างกันในแต่ละเรื่อง ${count(persons, (q) => q.romajis.size > 1)} คน`,
  `- มีชื่อในวงเล็บ (ชื่อเก่าหรือชื่ออื่น) ${count(persons, (q) => q.olds.size)} คน`,
  `- แบบรายงานตรวจทานข้อ 11 เสียงเดียวกันสะกดเสียงยาวต่าง ${count(persons, (q) => q.longVowel.size)} คน · ${bySite("longVowel") || "-"}`,
  `- เว็บอื่นเขียนต่างจากที่แปลง ${count(persons, (q) => q.diff.size)} คน · ${bySite("diff") || "-"}`,
  `- คันจิเดียวกันแต่คานะต่าง ${sameKanji.length} กลุ่ม · คานะเดียวกันแต่คันจิต่าง ${sameKana.length} กลุ่ม`,
  `- นักแสดงที่เว็บอื่นมี แต่เว็บหลักไม่มี ${extras.length} ครั้ง · ${
    Object.entries(extras.reduce((c, e) => ({ ...c, [e.site]: (c[e.site] ?? 0) + 1 }), {}))
      .map(([s, n]) => `${s} ${n}`)
      .join(" · ") || "-"
  }`,
  "",
  `- ความมั่นใจ ${LEVELS.map((l) => `${l} ${count(persons, (q) => q.level === l)} คน`).join(" · ")} · เรื่องที่ไม่มีคานะ ${noKana.length} เรื่องต้องกรอกเอง`,
  "",
  "## ต้องกรอกเองหรือตรวจสอบ",
  "",
  "| ระดับ | คันจิ | คานะ | อักษรโรมันที่แปลง | เรื่อง | เหตุผล |",
  "|---|---|---|---|---|---|",
  ...persons
    .filter((q) => q.level !== "มั่นใจ")
    .sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))
    .map(
      (q) =>
        `| ${q.level} | ${q.kanji} | ${q.kana} | ${[...q.romajis].join(" / ")} | ${q.codes.join(" ")} | ${q.why} |`,
    ),
  "",
  "## เรื่องที่ไม่มีคำอ่านคานะ ชื่อจากเว็บอื่นอย่างเดียว",
  "",
  ...noKanaRows.map((r) => `- ${r.code} · ${r.names.join(" · ")}`),
  "",
  "## รายคน",
  "",
  "| ระดับ | คันจิ | คานะ | อักษรโรมันที่แปลง | เรื่อง | ชื่อในวงเล็บ | เสียงยาวต่าง (ข้อ 11) | เว็บที่เขียนต่าง |",
  "|---|---|---|---|---|---|---|---|",
  ...persons.map(
    (q) =>
      `| ${q.level} | ${q.kanji} | ${q.kana} | ${[...q.romajis].join(" / ")}${/\s/.test(best(q)) ? "" : " (แบ่งนามสกุลไม่ได้)"} | ${q.codes.length} | ${[...q.olds].map(([k, r]) => `${k} ${r}`).join(" · ") || "-"} | ${[...q.longVowel].join(" · ") || "-"} | ${[...q.diff].join(" · ") || "-"} |`,
  ),
  "",
  "## คันจิเดียวกันแต่คานะต่าง",
  "",
  ...sameKanji.map((g) => `- ${g.map((q) => `${q.kanji} ${q.kana} (${q.codes.length} เรื่อง)`).join(" · ")}`),
  "",
  "## คานะเดียวกันแต่คันจิต่าง",
  "",
  ...sameKana.map((g) => `- ${g.map((q) => `${q.kanji} ${q.kana} (${q.codes.length} เรื่อง)`).join(" · ")}`),
  "",
  "## นักแสดงที่เว็บอื่นมี แต่เว็บหลักไม่มี",
  "",
  ...extras.map((e) => `- ${e.code} ${e.site} ${e.name}`),
];
const P = [
  "# ชื่อนักแสดงรายเรื่อง",
  "",
  "| เรื่อง | เว็บหลัก | คันจิ | คานะ | อักษรโรมันที่ได้ | ชื่อในวงเล็บ | เว็บที่เขียนต่าง |",
  "|---|---|---|---|---|---|---|",
  ...people.map(
    (p) =>
      `| ${p.code} | ${p.src} | ${p.kanji} | ${p.kana} | ${p.romaji}${p.split ? "" : " (แบ่งนามสกุลไม่ได้)"} | ${p.olds.map((o) => `${o.kanji} ${o.romaji}`).join(" · ") || "-"} | ${p.diff.join(" · ") || "-"} |`,
  ),
];
const plain = (q) => ({
  ...q,
  romajis: [...q.romajis],
  hows: [...q.hows],
  olds: [...q.olds],
  diff: [...q.diff],
  longVowel: [...q.longVowel],
  agree: [...q.agree],
  written: [...q.written],
});
const vdir = join(dir, "ตัวแปลง", `v${VER}`);
// รุ่นที่ล็อกแล้วห้ามเขียนทับ (BUGS ข้อ 943.4 พี่กัน "รุ่นสองเก็บไว้นะ ไม่ลบ ไม่ทับ") · ผลรอบนี้ยังเขียนที่รากโฟลเดอร์ตามเดิม
const locked = existsSync(join(vdir, "ล็อก.txt"));
if (locked) console.log(`รุ่น ${VER} ล็อกแล้ว ไม่เขียนทับโฟลเดอร์ ${vdir}`);
else mkdirSync(vdir, { recursive: true });
for (const [f, body] of [
  ["ชื่อนักแสดง.json", JSON.stringify({ ver: VER, people, persons: persons.map(plain), extras, noKana }, null, 1)],
  ["ชื่อนักแสดง.md", L.join("\n") + "\n"],
  ["ชื่อนักแสดง-รายเรื่อง.md", P.join("\n") + "\n"],
])
  if (!locked) writeFileSync(join(vdir, f), body);
writeFileSync(
  join(dir, "ชื่อนักแสดง.json"),
  JSON.stringify({ people, persons: persons.map(plain), extras, noKana }, null, 1),
);
writeFileSync(join(dir, "ชื่อนักแสดง.md"), L.join("\n") + "\n");
writeFileSync(join(dir, "ชื่อนักแสดง-รายเรื่อง.md"), P.join("\n") + "\n");
console.log(L.slice(4, 16).join("\n"));
