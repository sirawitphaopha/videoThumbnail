// สร้างสองไฟล์จากพจนานุกรม KANJIDIC2 ของ EDRDG (CC BY-SA 4.0)
// ① src/lib/kanjidic.tsv ครบทุกตัว ใช้ในหน้าพจนานุกรมคันจิ (BUGS ข้อ 1037) ความหมายไทยแยกอยู่ kanji-thai.tsv ไม่เขียนทับ
// ② src/lib/kanjiReadings.json คันจิแต่ละตัวอ่านได้กี่เสียง (BUGS ข้อ 1035.1)
//    ใช้บอกว่าเว็บอ่านคันจิของนักแสดงผิดเสียง หรือเขียนคนละชื่อ (src/lib/kanjiReading.ts)
// โหลด https://www.edrdg.org/kanjidic/kanjidic2.xml.gz มาเอง แล้วรัน node scripts/make-kanji-readings.mjs <ที่อยู่ไฟล์>
//    เก็บเสียงจีน (on) เสียงญี่ปุ่น (kun) และเสียงในชื่อคน (nanori) เป็นเสียงแบบ nameSound ไม่เก็บคำแปลกับข้อมูลอื่น
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { kanaToHepburn } from "../src/lib/kana.ts";
import { nameSound } from "../src/lib/nameSound.ts";

if (!process.argv[2]) throw new Error("ใส่ที่อยู่ไฟล์ kanjidic2.xml.gz");
const xml = gunzipSync(readFileSync(process.argv[2])).toString("utf8");
const sound = (kana) => nameSound(kanaToHepburn(kana));
const all = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

// ---------------------------------------------------------------- ① พจนานุกรมเต็ม
const text = (s) => s.replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").trim();
const rows = xml
  .split("<character>")
  .slice(1)
  .map((c) => {
    const one = (tag) => new RegExp(`<${tag}>([^<]+)`).exec(c)?.[1] ?? "";
    return [
      one("literal"),
      one("stroke_count"),
      one("grade"),
      one("freq"),
      all(c, /r_type="ja_on"[^>]*>([^<]+)/g).join(" "),
      all(c, /r_type="ja_kun"[^>]*>([^<]+)/g).join(" "),
      all(c, /<nanori>([^<]+)/g).join(" "),
      // ไม่มี m_lang คือภาษาอังกฤษ
      all(c, /<meaning>([^<]+)/g)
        .map(text)
        .join("; "),
    ];
  });
const HEAD = ["คันจิ", "ขีด", "ชั้นเรียน", "ความถี่", "เสียงจีน", "เสียงญี่ปุ่น", "เสียงในชื่อคน", "ความหมายอังกฤษ"];
writeFileSync(
  new globalThis.URL("../src/lib/kanjidic.tsv", import.meta.url),
  [HEAD, ...rows].map((r) => r.join("\t")).join("\n") + "\n",
);

// ---------------------------------------------------------------- ② เสียงอ่านแบบย่อ
const out = [];
for (const c of xml.split("<character>").slice(1)) {
  const kanji = /<literal>(.)<\/literal>/u.exec(c)?.[1];
  // ช่วงตัวอักษรที่ใช้ในชื่อคนจริง ตัวหายากที่พิมพ์ในเว็บไม่ได้ไม่เก็บ
  if (!kanji || !/[\u4e00-\u9fff]/.test(kanji)) continue;
  const names = all(c, /<nanori>([^<]+)/g);
  const known = names.length || /<(grade|freq|jlpt)>/.test(c);
  if (!known) continue;
  const reads = new Set();
  for (const r of [...all(c, /r_type="ja_on"[^>]*>([^<]+)/g), ...names]) reads.add(sound(r.replace(/[-.]/g, "")));
  // か.る คือ ตัวคันจิอ่าน か ตามด้วย る เก็บทั้งเสียงคันจิและทั้งคำ
  for (const r of all(c, /r_type="ja_kun"[^>]*>([^<]+)/g)) {
    const word = r.replaceAll("-", "");
    reads.add(sound(word.replace(".", "")));
    reads.add(sound(word.split(".")[0]));
  }
  reads.delete("");
  if (reads.size) out.push([kanji, [...reads].join(" ")]);
}
const version = /<database_version>([^<]+)/.exec(xml)?.[1] ?? "";
const body = out.map(([k, r]) => `  ${JSON.stringify(k)}: ${JSON.stringify(r)}`).join(",\n");
writeFileSync(new globalThis.URL("../src/lib/kanjiReadings.json", import.meta.url), `{\n${body}\n}\n`);
console.log(`KANJIDIC2 รุ่น ${version} พจนานุกรม ${rows.length} ตัว เสียงอ่านแบบย่อ ${out.length} ตัว`);
