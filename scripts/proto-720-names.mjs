// ต้นแบบข้อ 931.2 แปลงชื่อนักแสดงทุกคนจากคำอ่านคานะของ FANZA ด้วยตัวแปลงของโปรแกรม (src/lib/kana.ts)
// ① ชื่อเก่าในวงเล็บ 天然美月（天然かのん）แยกเป็นชื่อหลักกับชื่ออื่น ทั้งคันจิและคานะ
// ② แบ่งนามสกุลกับชื่อต้น ใช้ชื่อเว้นวรรคจากเว็บอื่นเป็นตัวบอกจุดแบ่ง (r18.dev JavLibrary ทั้งชื่อหลักและชื่ออื่น) แบ่งไม่ได้จดไว้
// ③ เทียบกับอักษรโรมันที่แต่ละเว็บเขียน บอกว่าเว็บไหนเขียนต่าง
// node scripts/proto-720-names.mjs <โฟลเดอร์ต้นแบบ> · เขียน ชื่อนักแสดง.json กับ ชื่อนักแสดง.md
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { englishReading, kanaToHepburn, looseRomaji } from "../src/lib/kana.ts";

const dir = process.argv[2];
const read = (code, site) => {
  const f = join(dir, "ข้อมูล", code, `${site}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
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
  return `${cap(kanaToHepburn(k.slice(0, -t.length)))} ${cap(kanaToHepburn(t))}`;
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
  const viaHint = englishReading(kana, ...hints);
  if (/\s/.test(viaHint)) return { romaji: viaHint, how: "ชื่อจากเว็บอื่น" };
  const viaKanji = byKanji(kanji, kana);
  if (viaKanji) return { romaji: viaKanji, how: "คันจิลงท้ายคานะ" };
  return { romaji: cap(kanaToHepburn(kana)), how: "" };
};

const people = [],
  extras = [];
for (const code of readdirSync(join(dir, "ข้อมูล")).sort()) {
  const fz = read(code, "FANZA");
  if (!fz) continue;
  const claimed = new Set();
  const others = ["r18.dev", "JavLibrary", "libredmm", "Jav321"].map((s) => [s, read(code, s)]).filter(([, m]) => m);
  for (const a of fz.actresses) {
    const k = parts(a.kanji || a.name),
      kana = parts(a.kana);
    // ชื่อเว้นวรรคจากเว็บอื่นที่เป็นคนเดียวกัน ใช้บอกจุดแบ่ง
    const hints = [];
    const written = {};
    for (const [site, m] of others)
      for (const x of m.actresses) {
        const same =
          (x.kanji && parts(x.kanji).main === k.main) ||
          (x.kanji && x.kanji === (a.kanji || a.name)) ||
          (x.romaji && looseRomaji(x.romaji) === looseRomaji(kanaToHepburn(kana.main)));
        if (!same) continue;
        claimed.add(x);
        if (x.romaji) {
          hints.push(x.romaji);
          written[site] = x.romaji;
        }
        hints.push(...(x.aliases ?? []));
      }
    const { romaji, how } = readName(k.main, kana.main, hints);
    const split = Boolean(how);
    const olds = k.olds.map((o, i) => ({
      kanji: o,
      kana: kana.olds[i] ?? "",
      ...(kana.olds[i] ? readName(o, kana.olds[i], hints) : { romaji: "", how: "" }),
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
      .filter(([, w]) => !sameName(w, romaji) || !/\s/.test(w))
      .map(([s, w]) => `${s} เขียน ${w}${isOld(w) ? " (ชื่อในวงเล็บ)" : !/\s/.test(w) ? " (ติดกัน)" : ""}`);
    people.push({ code, kanji: k.main, kana: kana.main, romaji, how, split, olds, written, diff });
  }
  for (const [site, m] of others)
    for (const x of m.actresses)
      if (!claimed.has(x)) extras.push({ code, site, name: [x.kanji, x.romaji].filter(Boolean).join(" / ") });
}

const L = [
  "# ชื่อนักแสดงจากคำอ่านคานะของ FANZA",
  "",
  "> BUGS ข้อ 931.2 · ตัวแปลงของโปรแกรม src/lib/kana.ts · ชื่อตอนหนังออก อาจไม่ใช่ชื่อปัจจุบัน",
  "",
  "| เรื่อง | คันจิ | คานะ | อักษรโรมันที่ได้ | ชื่อในวงเล็บ | เว็บที่เขียนต่าง |",
  "|---|---|---|---|---|---|",
];
for (const p of people)
  L.push(
    `| ${p.code} | ${p.kanji} | ${p.kana} | ${p.romaji}${p.split ? "" : " (แบ่งนามสกุลไม่ได้)"} | ${p.olds.map((o) => `${o.kanji} ${o.romaji}`).join(" · ") || "-"} | ${p.diff.join(" · ") || "-"} |`,
  );
L.push(
  "",
  `รวม ${people.length} คน · แบ่งนามสกุลได้ ${people.filter((p) => p.split).length} · มีชื่อในวงเล็บ ${people.filter((p) => p.olds.length).length} · เว็บอื่นเขียนต่าง ${people.filter((p) => p.diff.length).length}`,
);
if (extras.length)
  L.push("", "## นักแสดงที่เว็บอื่นมี แต่ FANZA ไม่มี", "", ...extras.map((e) => `- ${e.code} ${e.site} ${e.name}`));
writeFileSync(join(dir, "ชื่อนักแสดง.json"), JSON.stringify({ people, extras }, null, 1));
writeFileSync(join(dir, "ชื่อนักแสดง.md"), L.join("\n") + "\n");
console.log(L.slice(4).join("\n"));
