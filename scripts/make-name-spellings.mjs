// สร้างตารางชื่อญี่ปุ่นที่สะกดตัวโรมันไม่ตรงเฮปเบิร์น เช่น ありす เขียน Alice (BUGS ข้อ 584.191 พี่กัน "เธอไปค้นชื่อญี่ปุ่นที่อ่านอังกิด มาเก็บไว้เลย")
// ที่มา รายชื่อตั้งต้นของ Javinizer (src-tauri/data/javinizer-actresses.csv MIT) มีตัวอ่านคานะ นามสกุล ชื่อต้น แยกกัน
// ไล่จุดแบ่งตัวอ่านทุกจุด ส่วนหนึ่งตรงเฮปเบิร์นของนามสกุลหรือชื่อต้น อีกส่วนไม่ตรง จดคู่ ตัวอ่าน → ตัวสะกด · เก็บเฉพาะคู่ที่เจออย่างน้อย 1 คน
// ใช้: node --experimental-strip-types scripts/make-name-spellings.mjs · ได้ src/lib/nameSpellings.json (ตัวตรวจชื่อ kana.ts อ่าน)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const k = await import(pathToFileURL(resolve("src/lib/kana.ts")).href);
const csv = readFileSync("src-tauri/data/javinizer-actresses.csv", "utf8").split(/\r?\n/).slice(1);
const cell = (line) => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1]);
const isKana = (s) => /^[぀-ヿー]+$/.test(s);
const L = k.looseRomaji;
const found = new Map();
let rows = 0;
for (const line of csv) {
  const c = cell(line);
  if (c.length < 4) continue;
  const [, last, first, jp] = c;
  if (!last || !first || !isKana(jp)) continue;
  rows++;
  const chars = [...jp];
  if (L(k.kanaToHepburn(jp)) === L(last + first)) continue;
  for (let i = 1; i < chars.length; i++) {
    const a = chars.slice(0, i).join(""),
      b = chars.slice(i).join("");
    const ha = L(k.kanaToHepburn(a)),
      hb = L(k.kanaToHepburn(b));
    let kana = "",
      spell = "";
    if (ha === L(last) && hb !== L(first)) {
      kana = b;
      spell = first;
    } else if (hb === L(first) && ha !== L(last)) {
      kana = a;
      spell = last;
    } else continue;
    const key = k.kanaToHepburn(kana);
    // ตัวสะกดต้องเป็นตัวอักษรล้วน และไม่ใช่แค่ตัวพิมพ์ต่าง
    if (!/^[A-Za-z'-]+$/.test(spell) || L(spell) === L(key)) continue;
    const kh = [...kana]
      .map((ch) =>
        String.fromCharCode(
          ch.charCodeAt(0) >= 0x30a1 && ch.charCodeAt(0) <= 0x30f6 ? ch.charCodeAt(0) - 0x60 : ch.charCodeAt(0),
        ),
      )
      .join("");
    const m = found.get(kh) ?? new Map();
    const sp = spell[0].toUpperCase() + spell.slice(1).toLowerCase();
    m.set(sp, (m.get(sp) ?? 0) + 1);
    found.set(kh, m);
    break;
  }
}
const out = {};
for (const [kana, m] of [...found].sort((x, y) => x[0].localeCompare(y[0], "ja")))
  out[kana] = [...m].sort((x, y) => y[1] - x[1]).map(([s]) => s);
// เขียนผลดิบไว้ดูเทียบ ไฟล์จริงคัดแล้วเติมเองที่ src/lib/nameSpellings.json ห้ามเขียนทับ
const file = (await import("node:path")).join((await import("node:os")).tmpdir(), "name-spellings-raw.json");
writeFileSync(
  file,
  JSON.stringify(
    {
      _note: "ตัวอ่านคานะ → ตัวสะกดโรมันที่ไม่ตรงเฮปเบิร์น สร้างจาก scripts/make-name-spellings.mjs (BUGS ข้อ 584.191)",
      map: out,
    },
    null,
    1,
  ) + "\n",
);
console.log(`อ่าน ${rows} คน ได้ ${Object.keys(out).length} ตัวอ่าน`);
