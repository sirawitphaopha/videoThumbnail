// เติมช่องที่ตัวอ่านของโปรแกรมทิ้งไป ลงไฟล์ข้อมูลที่ดึงมาแล้ว จากของดิบที่เก็บไว้ ไม่ออกเน็ต (BUGS ข้อ 965)
// ตัวอ่าน libredmm ทิ้งคานะ (ช่อง ruby) ทั้ง 1,127 ครั้ง · ทุกเว็บของ DMM มีเลขประจำตัวนักแสดงกับชื่อไฟล์รูปที่ไม่ได้เก็บ
// เติมเฉพาะช่องที่ว่าง ไม่ทับของเดิม · สำรองไฟล์เดิมก่อนเขียนทุกไฟล์ · ไม่แตะ JavLibrary (สคริปต์ดึงเขียนไฟล์นั้นอยู่ และหน้าเว็บไม่มีเลขกับคานะ)
// พี่กันสั่ง "ก็อัปเดต json ที่ดึงข้อมูลให้ครบนะ"
// node scripts/proto-720-fill-raw.mjs <โฟลเดอร์ทั้งคลัง>
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { imgKey, readRaw } from "./lib/proto-raw-actresses.mjs";

const dir = process.argv[2];
const isJp = (x) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(x ?? "");
const bare = (x) =>
  String(x ?? "")
    .replace(/[（(].*$/, "")
    .trim();
const lines = (f) =>
  readFileSync(f, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
/** ชื่ออักษรโรมันล้วน (AIKA JULIA MIYABI) จับด้วยชื่อตรงตัว · ชื่อเดียวกันแต่เลขต่างกันหลายคน (AIKA สองคนใน DVAJ-535) ไม่เติม */
function sameNameOnly(src, a) {
  const hit = src.filter((x) => x.kanji && x.kanji === (a.name || a.kanji));
  const ids = new Set(hit.map((x) => x.id));
  return ids.size === 1 ? hit[0] : null;
}
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

for (const site of ["FANZA", "r18.dev", "libredmm", "Jav321"]) {
  const file = join(dir, "ข้อมูล", `${site}.jsonl`);
  const rawFile = join(dir, "ดิบ", `${site}.jsonl`);
  if (!existsSync(file) || !existsSync(rawFile)) continue;
  const raw = new Map(lines(rawFile).map((r) => [r.code, String(r.raw ?? "")]));
  const metas = lines(file);
  const n = { คน: 0, เติมคานะ: 0, เติมเลข: 0, เติมรูป: 0, จับคู่ไม่ได้: 0 };
  for (const m of metas) {
    const src = raw.has(m.code) ? readRaw(site, raw.get(m.code)) : [];
    for (const a of m.actresses ?? []) {
      n.คน++;
      const kanji = bare([a.kanji, a.name].find(isJp));
      const img = imgKey(a.thumb);
      // จับคู่ด้วยชื่อไฟล์รูปก่อน แล้วค่อยคันจิ แล้วค่อยชื่อโรมันตรงตัว
      const r =
        (img && src.find((x) => x.img === img)) ||
        (kanji && src.find((x) => bare(x.kanji) === kanji)) ||
        (a.romaji && src.find((x) => x.romaji && x.romaji === a.romaji)) ||
        sameNameOnly(src, a);
      if (!r) {
        n.จับคู่ไม่ได้++;
        continue;
      }
      if (!a.kana && r.kana) {
        a.kana = r.kana;
        n.เติมคานะ++;
      }
      if (!a.dmmId && r.id) {
        a.dmmId = r.id;
        n.เติมเลข++;
      }
      if (!a.img && r.img) {
        a.img = r.img;
        n.เติมรูป++;
      }
    }
  }
  copyFileSync(file, `${file}.ก่อนเติม-${stamp}`);
  writeFileSync(file, metas.map((m) => JSON.stringify(m)).join("\n") + "\n");
  console.log(site, JSON.stringify(n));
}
