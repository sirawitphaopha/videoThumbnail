// ตารางรายเรื่อง เชื่อมระบบดึงข้อมูลกับระบบหาประวัตินักแสดง (BUGS ข้อ 963 963.1 963.2 964 965)
// แถวละนักแสดงหนึ่งคนในหนังหนึ่งเรื่อง ทุกคอลัมน์ชื่อมาจากของดิบที่เว็บส่งมาจริง หัวคอลัมน์วงเล็บชื่อแหล่ง
// จับคนเดียวกันข้ามเว็บด้วยเลขประจำตัวนักแสดง DMM (r18.dev libredmm Jav321) กับชื่อไฟล์รูป (ทุกเว็บของ DMM) ก่อนเทียบชื่อ
// พี่กันสั่ง "รหัส A มีชื่อโรมัน คันจิ เเละคานะอะไร เเละค้นใน mina เเล้วได้ชื่อตรงกันไหม" · "ลองมาเป้น csv"
// อ่านไฟล์ที่ดึงไว้อย่างเดียว ไม่ออกเน็ต · node scripts/proto-720-names-minnano-csv.mjs <โฟลเดอร์ทั้งคลัง>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { looseRomaji } from "../src/lib/kana.ts";
import { loadJavinizer } from "./lib/proto-720-names-jv.mjs";
import { readRaw } from "./lib/proto-raw-actresses.mjs";

const dir = process.argv[2];
const v4dir = join(dir, "ตัวแปลง", "v4");
const jsonl = (f) =>
  existsSync(f)
    ? readFileSync(f, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
const isJp = (x) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(x ?? "");
const bare = (x) => String(x ?? "").replace(/[（(].*$/, "").trim();
const hira = (s) => String(s ?? "").replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const flat = (s) => hira(bare(s)).replace(/[\s・]/g, "");
// สะกดคนละระบบของเสียงเดียวกัน Sirato กับ Shirato · Haduki กับ Hazuki (BUGS ข้อ 963)
const words = (s) =>
  String(s ?? "")
    .split(/[\s,()_]+/)
    .filter(Boolean)
    .map((x) =>
      looseRomaji(
        x
          .toLowerCase()
          .replace(/si/g, "shi")
          .replace(/ti/g, "chi")
          .replace(/tu/g, "tsu")
          .replace(/du/g, "zu")
          .replace(/hu/g, "fu")
          .replace(/zi/g, "ji")
          .replace(/sshi/g, "shi"),
      ).replace(/ii/g, "i"),
    )
    .sort()
    .join(" ");
// ชื่อไม่มีอักษรโรมันแปลงแล้วเป็นค่าว่าง ห้ามนับว่าตรงกัน (บั๊กเดียวกับสคริปต์มินนาโน BUGS ข้อ 964)
const sameName = (a, b) => Boolean(a && b && words(a) && words(b)) && words(a) === words(b);

// ---------------------------------------------------------------- ของดิบของแต่ละเว็บ
const RAW = Object.fromEntries(
  ["FANZA", "r18.dev", "libredmm", "Jav321"].map((s) => [s, new Map(jsonl(join(dir, "ดิบ", `${s}.jsonl`)).map((r) => [r.code, String(r.raw ?? "")]))]),
);
const javlib = new Map(jsonl(join(dir, "ข้อมูล", "JavLibrary.jsonl")).map((m) => [m.code, m]));

// ---------------------------------------------------------------- ผลมินนาโน แถวหลังชนะ · ตาราง Javinizer · ตัวแปลงรุ่น 3
const minnano = new Map();
for (const r of jsonl(join(v4dir, "minnano.jsonl"))) minnano.set(r.want, r);
const jvRows = loadJavinizer();
const v3 = JSON.parse(readFileSync(join(dir, "ตัวแปลง", "v3", "ชื่อนักแสดง.json"), "utf8"));
/** ชื่อโรมันที่รู้ของคันจิหนึ่งชื่อ จากตาราง Javinizer กับประวัติมินนาโน */
function romansOfKanji(kanji) {
  const k = bare(kanji);
  if (!k) return [];
  const jv = jvRows.filter((r) => r.jp === k).map((r) => r.full);
  const mn = [...minnano.values()]
    .map((x) => x.result?.profile)
    .filter((p) => p && [p.kanji, ...(p.aliasNotes ?? []).map((a) => a.name)].includes(k))
    .flatMap((p) => [p.roman, ...(p.aliasNotes ?? []).map((a) => a.roman)].filter(Boolean));
  return [...jv, ...mn];
}

// ---------------------------------------------------------------- รวมคนเดียวกันข้ามเว็บในแต่ละเรื่อง
const codes = new Set([...Object.values(RAW).flatMap((m) => [...m.keys()]), ...javlib.keys()]);
const rows = [];
for (const code of [...codes].sort()) {
  const people = [];
  const kanjiOf = (e) =>
    Object.values(e.by)
      .map((a) => bare(a.kanji))
      .filter(isJp);
  const add = (site, a) => {
    const e = people.find(
      (p) =>
        (a.id && p.ids.has(a.id)) ||
        (a.img && p.imgs.has(a.img)) ||
        (isJp(a.kanji) && kanjiOf(p).includes(bare(a.kanji))) ||
        (a.hint && kanjiOf(p).includes(bare(a.hint))) ||
        (a.romaji && !isJp(a.romaji) && Object.values(p.by).some((b) => sameName(b.romaji, a.romaji))) ||
        (a.romaji && !isJp(a.romaji) && kanjiOf(p).some((k) => romansOfKanji(k).some((r) => sameName(r, a.romaji)))),
    );
    const t = e ?? { by: {}, ids: new Set(), imgs: new Set() };
    if (!e) people.push(t);
    if (!t.by[site]) t.by[site] = a;
    if (a.id) t.ids.add(a.id);
    if (a.img) t.imgs.add(a.img);
  };
  // libredmm มีทั้งเลขประจำตัว รูป คันจิ คานะ ใส่ก่อนเป็นแกน แล้วค่อยเว็บที่ข้อมูลน้อยกว่า
  for (const site of ["libredmm", "r18.dev", "FANZA", "Jav321"]) {
    const t = RAW[site].get(code);
    if (t) for (const a of readRaw(site, t)) add(site, a);
  }
  // JavLibrary เขียนบางคนเป็นอีกชื่อทั้งชื่อ (妃ひかり เป็น Iwasa Mei) ตัวแปลงรุ่น 3 จับคู่ไว้แล้ว ใช้คู่นั้นช่วย
  for (const a of javlib.get(code)?.actresses ?? []) {
    const romaji = a.romaji || a.name;
    const hint = v3.people.find((p) => p.code === code && p.written?.JavLibrary && sameName(p.written.JavLibrary, romaji))?.kanji;
    add("JavLibrary", { romaji, aliases: a.aliases ?? [], hint });
  }
  for (const p of people) rows.push({ code, ...p });
}

// ---------------------------------------------------------------- เทียบกับมินนาโน
/** ข้อมูลที่มินนาโนให้ คนที่ตัวอ่านอ่านเร็วเกินแต่หน้าดิบเป็นหน้าประวัติ อ่านคันจิ คานะ โรมันจากหัวหน้าเว็บดิบ (BUGS ข้อ 961) */
function fromMinnano(r) {
  if (!r) return { kind: "ยังไม่ได้ค้น" };
  const p = r.result?.profile;
  // หน้ามินนาโนลิงก์ไปหน้ารวมหนังของนักแสดงที่ DMM มีเลขประจำตัวเดียวกับ r18.dev libredmm Jav321 (actress%3D1021359)
  const page = r.html && existsSync(join(v4dir, "ดิบ", r.html)) ? readFileSync(join(v4dir, "ดิบ", r.html), "utf8") : "";
  const dmm = [...new Set([...page.matchAll(/actress%3D(\d+)/g)].map((x) => Number(x[1])))];
  if (p) {
    const notes = p.aliasNotes ?? [];
    return {
      dmm,
      kind: "ได้ประวัติ",
      kanji: p.kanji,
      kana: p.kana,
      roman: [p.roman, ...notes.map((a) => a.roman)].find(Boolean) ?? "",
      names: [p.kanji, ...notes.map((a) => a.name)].filter(Boolean),
      kanas: [p.kana, ...notes.map((a) => a.kana)].filter(Boolean),
      romans: [p.roman, ...notes.map((a) => a.roman)].filter(Boolean),
      aliasText: notes
        .filter((a) => a.name && a.name !== p.kanji)
        .map((a) => [a.name, a.kana, a.roman].filter(Boolean).join(" / ") + (a.note ? ` (${a.note})` : ""))
        .join(" · "),
      url: p.url ?? r.pageUrl,
    };
  }
  const html = page;
  const t = /<title>([^（<]+)（([^）<]+)）AV女優プロフィール/.exec(html);
  if (t) {
    const roman = /<h1[^>]*>[\s\S]*?\/\s*([A-Za-z][A-Za-z .'-]+)\s*</.exec(html)?.[1]?.trim() ?? "";
    return {
      dmm,
      kind: "อ่านเร็วเกิน ได้จากหน้าดิบ",
      kanji: t[1].trim(),
      kana: t[2].trim(),
      roman,
      names: [t[1].trim()],
      kanas: [t[2].trim()],
      romans: [roman].filter(Boolean),
      url: r.pageUrl,
    };
  }
  const kind = { none: "ไม่เจอ", many: "เจอหลายคน", error: "ผิดพลาด" }[r.result?.kind] ?? r.result?.kind ?? "-";
  return { kind, candidates: (r.result?.candidates ?? []).length, url: r.pageUrl };
}
/** ชื่อที่เคยเอาไปค้นมินนาโน หาจากทุกชื่อของคนนี้ บอกว่าชื่อนั้นมาจากเว็บไหน (พี่กันสั่ง "ค้นคันจิของ fanza ก็เขียน" BUGS ข้อ 965) */
function searched(row) {
  const tries = [
    ["คันจิ FANZA", row.by.FANZA?.kanji],
    ["คันจิ r18.dev", row.by["r18.dev"]?.kanji],
    ["คันจิ libredmm", row.by.libredmm?.kanji],
    ["คันจิ Jav321", row.by.Jav321?.kanji],
    ["โรมัน r18.dev", row.by["r18.dev"]?.romaji],
    ["โรมัน JavLibrary", row.by.JavLibrary?.romaji],
  ];
  // ชื่อมีวงเล็บ ตอนค้นมินนาโนใช้ชื่อนอกวงเล็บ (ひなたなつ（日向なつ） ค้นด้วย ひなたなつ) ลองทั้งสองแบบ
  for (const [from, name] of tries)
    for (const n of [name, bare(name)]) if (n && minnano.has(n)) return { r: minnano.get(n), name: n, from };
  for (const [from, name] of tries)
    if (name) {
      const alt = [...minnano.values()].find((x) => (isJp(name) && x.result?.profile?.kanji === bare(name)) || sameName(x.want, name));
      if (alt) return { r: alt, name: alt.want, from: `${from} (อีกชื่อของคนเดียวกัน)` };
    }
  return { r: null, name: "", from: "" };
}

// ---------------------------------------------------------------- เขียนตาราง
const paren = (x) => /[（(](.+)[）)]/.exec(x ?? "")?.[1] ?? "";
const out = [];
for (const row of rows) {
  const F = row.by.FANZA ?? {},
    R = row.by["r18.dev"] ?? {},
    L = row.by.libredmm ?? {},
    J = row.by.Jav321 ?? {},
    JL = row.by.JavLibrary ?? {};
  const kanji = bare(F.kanji || R.kanji || L.kanji || J.kanji);
  const kana = bare(F.kana || R.kana || L.kana);
  const v3p = v3.people.find((p) => p.code === row.code && kanji && bare(p.kanji) === kanji);
  const romaji = v3p?.romaji || R.romaji || JL.romaji || "";
  const jv = jvRows.find((r) => (kanji && r.jp === kanji) || sameName(r.full, romaji));
  const s = searched(row);
  const m = fromMinnano(s.r);
  const has = Boolean(m.names);
  const kanjiOk = !has || !kanji ? "-" : m.kanji === kanji ? "ตรง" : m.names.includes(kanji) ? "ตรงชื่ออื่น" : "ไม่ตรง";
  const kanaOk = !has || !kana ? "-" : flat(m.kana) === flat(kana) ? "ตรง" : m.kanas.some((k) => flat(k) === flat(kana)) ? "ตรงชื่ออื่น" : "ไม่ตรง";
  const romajiOk = !has || !romaji || !m.romans.length ? "-" : m.romans.some((x) => sameName(x, romaji)) ? "ตรง" : "ไม่ตรง";
  // ชื่ออื่นจากเว็บดึงข้อมูล ชื่อในวงเล็บของ FANZA กับ libredmm และช่องชื่ออื่นของ JavLibrary (BUGS ข้อ 963.2)
  const aliases = [
    paren(F.kanji) && `FANZA ${paren(F.kanji)} / ${paren(F.kana)}`,
    paren(L.kanji) && !paren(F.kanji) && `libredmm ${paren(L.kanji)} / ${paren(L.kana)}`,
    ...(JL.aliases ?? []).filter((x) => !sameName(x, JL.romaji)).map((x) => `JavLibrary ${x}`),
  ].filter(Boolean);
  // เทียบทุกเว็บกับ FANZA ก่อนถึงส่วนมินนาโน (พี่กัน "คันจิ คานะ โรมัน ตรงกับ fanza ไหม" BUGS ข้อ 965)
  // FANZA ไม่มีโรมัน ใช้ชื่อไฟล์รูป DMM เป็นตัวตั้ง · FANZA ไม่มีเรื่อง ใช้ libredmm เป็นตัวตั้งแทน
  const ref = F.kanji ? "FANZA" : L.kanji ? "libredmm" : "";
  const refKanji = bare(F.kanji || L.kanji),
    refKana = bare(F.kana || L.kana);
  const img = [...row.imgs][0] ?? "";
  const diffs = (pairs, eq) => {
    const got = pairs.filter(([, v]) => v);
    if (!got.length) return "-";
    const bad = got.filter(([, v]) => !eq(v));
    return bad.length ? `ต่าง ${bad.map(([k, v]) => `${k} ${v}`).join(" · ")}` : `ตรงทุกเว็บ (${got.length})`;
  };
  const kanjiVsRef = !refKanji ? "ไม่มีตัวตั้ง" : diffs([["FANZA", F.kanji], ["r18.dev", R.kanji], ["libredmm", L.kanji], ["Jav321", J.kanji], ["Javinizer", jv?.jp]].filter(([k]) => k !== ref), (v) => bare(v) === refKanji);
  const kanaVsRef = !refKana ? "ไม่มีตัวตั้ง" : diffs([["FANZA", F.kana], ["r18.dev", R.kana], ["libredmm", L.kana]].filter(([k]) => k !== ref), (v) => flat(v) === flat(refKana));
  const romajiVsImg = !img ? "ไม่มีชื่อไฟล์รูป" : diffs([["r18.dev", R.romaji], ["JavLibrary", JL.romaji], ["Javinizer", jv?.full], ["ตัวแปลงรุ่น 3", v3p?.romaji]], (v) => sameName(v, img));
  const dmmOk = !m.dmm?.length || !row.ids.size ? "-" : m.dmm.some((x) => row.ids.has(x)) ? "ตรง" : "ไม่ตรง";
  const allKanji = [F.kanji, R.kanji, L.kanji, J.kanji].filter(isJp).map(bare);
  const kanjiNever = allKanji.length && !has && !allKanji.some((k) => minnano.has(k));
  out.push([
    row.code,
    F.kanji ?? "",
    F.kana ?? "",
    img,
    R.romaji ?? "",
    R.kanji ?? "",
    R.kana ?? "",
    JL.romaji ?? "",
    L.kanji ?? "",
    L.kana ?? "",
    J.kanji ?? "",
    [...row.ids].join(" "),
    jv?.jp ?? "",
    jv?.full ?? "",
    v3p?.romaji ?? "",
    ref,
    kanjiVsRef,
    kanaVsRef,
    romajiVsImg,
    s.name,
    s.from,
    m.kind,
    m.kanji ?? "",
    m.kana ?? "",
    m.roman ?? "",
    (m.dmm ?? []).join(" "),
    dmmOk,
    aliases.join(" · "),
    m.aliasText ?? "",
    kanjiOk,
    kanaOk,
    romajiOk,
    [
      Object.keys(row.by).join() === "JavLibrary" ? "มีชื่อแค่ใน JavLibrary (นักแสดงร่วมฉากที่เว็บอื่นไม่จด หรือจับคู่ไม่ได้)" : "",
      dmmOk === "ไม่ตรง" && (kanjiOk === "ตรงชื่ออื่น" || kanaOk === "ตรงชื่ออื่น") ? "เลข DMM ต่างเพราะเปลี่ยนชื่อ DMM ออกเลขใหม่" : "",
      m.candidates ? `ผู้สมัคร ${m.candidates} คน` : "", kanjiNever ? `คันจิ ${allKanji[0]} ยังไม่เคยเอาไปค้น` : ""].filter(Boolean).join(" · "),
    m.url ?? "",
  ]);
}
const HEAD = [
  "รหัสหนัง",
  "คันจิ (FANZA)",
  "คานะ (FANZA)",
  "ชื่อไฟล์รูป DMM (ทุกเว็บใช้ชื่อเดียวกัน)",
  "โรมัน (r18.dev)",
  "คันจิ (r18.dev)",
  "คานะ (r18.dev)",
  "โรมัน (JavLibrary)",
  "คันจิ (libredmm)",
  "คานะ (libredmm)",
  "คันจิ (Jav321)",
  "เลขนักแสดง DMM (r18.dev libredmm Jav321)",
  "คันจิ (Javinizer)",
  "โรมัน (Javinizer)",
  "โรมัน (ตัวแปลงรุ่น 3)",
  "ตัวตั้งที่ใช้เทียบ",
  "คันจิตรงกับตัวตั้งไหม",
  "คานะตรงกับตัวตั้งไหม",
  "โรมันตรงกับชื่อไฟล์รูปไหม",
  "ค้นมินนาโนด้วย",
  "ชื่อที่ค้นมาจาก",
  "ผลมินนาโน",
  "คันจิ (มินนาโน)",
  "คานะ (มินนาโน)",
  "โรมัน (มินนาโน)",
  "เลขนักแสดง DMM (มินนาโน)",
  "เลข DMM ตรงไหม",
  "ชื่ออื่นจากเว็บดึงข้อมูล",
  "ชื่ออื่น (มินนาโน)",
  "คันจิตรงไหม",
  "คานะตรงไหม",
  "โรมันตรงไหม",
  "หมายเหตุ",
  "ลิงก์มินนาโน",
];
const cell = (v) => {
  const t = String(v ?? "");
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
// BOM ให้ Excel อ่านภาษาไทยกับญี่ปุ่นถูก
const file = join(v4dir, "ชื่อรายเรื่อง-เทียบมินนาโน.csv");
writeFileSync(file, "\ufeff" + [HEAD, ...out].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n");
const count = (i) => out.reduce((m, r) => ((m[r[i]] = (m[r[i]] ?? 0) + 1), m), {});
console.log(`แถว ${out.length} เรื่อง ${new Set(out.map((r) => r[0])).size} · ${file}`);
const col = (h) => HEAD.indexOf(h);
console.log("ผลมินนาโน", count(col("ผลมินนาโน")));
console.log("ค้นด้วยชื่อจาก", count(col("ชื่อที่ค้นมาจาก")));
console.log("เลข DMM", count(col("เลข DMM ตรงไหม")));
console.log("คันจิ", count(col("คันจิตรงไหม")), "คานะ", count(col("คานะตรงไหม")), "โรมัน", count(col("โรมันตรงไหม")));
