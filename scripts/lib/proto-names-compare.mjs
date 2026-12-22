// กติกาเทียบชื่อระหว่างเว็บของตาราง csv รายเรื่อง ใช้ร่วมกันระหว่างตัวสร้างตารางกับตัวรวมแถวซ้ำ (BUGS ข้อ 965 1022.3)
import { looseRomaji } from "../../src/lib/kana.ts";

export const bare = (x) =>
  String(x ?? "")
    .replace(/[（(].*$/, "")
    .trim();
const hira = (s) => String(s ?? "").replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const flat = (s) => hira(bare(s)).replace(/[\s・]/g, "");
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
export const sameName = (a, b) => Boolean(a && b && words(a) && words(b)) && words(a) === words(b);

const diffs = (pairs, eq) => {
  const got = pairs.filter(([, v]) => v);
  if (!got.length) return "-";
  const bad = got.filter(([, v]) => !eq(v));
  return bad.length ? `ต่าง ${bad.map(([k, v]) => `${k} ${v}`).join(" · ")}` : `ตรงทุกเว็บ (${got.length})`;
};

/** เทียบทุกเว็บกับ FANZA (พี่กัน "คันจิ คานะ โรมัน ตรงกับ fanza ไหม" BUGS ข้อ 965) FANZA ไม่มีเรื่อง ใช้ libredmm เป็นตัวตั้งแทน
    FANZA ไม่มีโรมัน ใช้ชื่อไฟล์รูป DMM เป็นตัวตั้ง · kanji kana roma เป็นชื่อต่อเว็บ */
export function vsRef({ kanji, kana, roma, img }) {
  const ref = kanji.FANZA ? "FANZA" : kanji.libredmm ? "libredmm" : "";
  const refKanji = bare(kanji.FANZA || kanji.libredmm);
  const refKana = bare(kana.FANZA || kana.libredmm);
  const others = (names, order) => order.filter((k) => k !== ref).map((k) => [k, names[k]]);
  return {
    ref,
    kanji: !refKanji
      ? "ไม่มีตัวตั้ง"
      : diffs(others(kanji, ["FANZA", "r18.dev", "libredmm", "Jav321", "Javinizer"]), (v) => bare(v) === refKanji),
    kana: !refKana
      ? "ไม่มีตัวตั้ง"
      : diffs(others(kana, ["FANZA", "r18.dev", "libredmm"]), (v) => flat(v) === flat(refKana)),
    roma: !img
      ? "ไม่มีชื่อไฟล์รูป"
      : diffs(others(roma, ["r18.dev", "JavLibrary", "Javinizer", "ตัวแปลงรุ่น 3"]), (v) => sameName(v, img)),
  };
}
