// ส่วนรุ่น 3 ของตัวแปลงชื่อ ตารางชื่อ Javinizer กับตัวเดานามสกุล (BUGS ข้อ 943.3 943.4)
// แยกจาก scripts/proto-720-names.mjs ตอนไฟล์ยาวเกิน 450 บรรทัด
import { readFileSync } from "node:fs";
import { kanaToHepburn, latinName, looseRomaji } from "../../src/lib/kana.ts";

const cap = (w) => w.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
const hira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** ตารางชื่อนักแสดงของ Javinizer 10,520 คน (MIT · BUGS ข้อ 469.2) FullName นามสกุลก่อน · JapaneseName เป็นคันจิหรือคานะ */
export const loadJavinizer = () =>
  readFileSync(new globalThis.URL("../../src-tauri/data/javinizer-actresses.csv", import.meta.url), "utf8")
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split('","').map((x) => x.replace(/^"|"$/g, "").trim()))
    .map(([full, last, first, jp]) => ({ full, last, first, jp }));

// ---------------------------------------------------------------- รุ่น 3 คลังนามสกุลจากคลังเอง (BUGS ข้อ 943.2)
// นามสกุลคานะจากคนที่แบ่งได้แล้ว เช่น わたなべ Watanabe · คนที่ยังแบ่งไม่ได้ ถ้าคานะขึ้นต้นด้วยนามสกุลในคลัง และเหลือชื่อต้นอย่างน้อย 2 ตัว แบ่งตรงนั้น
// ชื่อเดียวจริงส่วนใหญ่สั้นไม่เกิน 3 ตัว จึงลองเฉพาะคานะตั้งแต่ 4 ตัว · นามสกุลต้องยาวอย่างน้อย 2 ตัว
/** เดานามสกุลให้คนที่ยังแบ่งไม่ได้ แก้ people ในที่ (รุ่น 3) */
export function guessSurnames(people, jvRows) {
  const surnames = new Map();
  for (const p of people) {
    if (!p.split || p.how === "ชื่อตัวอังกฤษ") continue;
    const sur = p.romaji.split(" ")[0];
    const h = hira(p.kana.replace(/\s+/g, ""));
    for (let i = 2; i < h.length - 1; i++)
      if (looseRomaji(kanaToHepburn(h.slice(0, i), p.kanji)) === looseRomaji(sur)) {
        const k = h.slice(0, i);
        surnames.set(k, { sur, kanji: [...(surnames.get(k)?.kanji ?? []), [...p.kanji].slice(0, 2).join("")] });
        break;
      }
  }
  for (const p of people) {
    if (p.split) continue;
    const h = hira(p.kana.replace(/\s+/g, ""));
    if (h.length < 4) continue;
    for (let i = h.length - 2; i >= 2; i--) {
      const got = surnames.get(h.slice(0, i));
      // คันจิสองตัวแรกต้องตรงกับคนที่ให้นามสกุลนี้ กัน 桐山 ได้นามสกุล きりや ของ 桐谷 (BUGS ข้อ 943.3)
      if (!got || !got.kanji.includes([...p.kanji].slice(0, 2).join(""))) continue;
      const sur = got.sur;
      p.romaji = `${cap(sur.toLowerCase())} ${cap(kanaToHepburn(h.slice(i), p.kanji))}`;
      p.how = "นามสกุลจากคลัง";
      p.split = true;
      break;
    }
  }
  // ตัวเดาจาก Javinizer (BUGS ข้อ 943.4) ① คันจิสองตัวแรกตรงกับคนในตาราง และคานะขึ้นต้นด้วยเสียงนามสกุลของคนนั้น
  // ② ไม่มีคันจิตรง ใช้นามสกุลคานะที่ได้จากแถวที่เขียนชื่อญี่ปุ่นเป็นคานะ ยาวอย่างน้อย 3 ตัว เลือกตัวยาวสุด
  const jvSurKana = new Map();
  const jvSurKanji = new Map();
  for (const r of jvRows) {
    if (!r.last || !r.jp) continue;
    if (/^[\u3041-\u3096\u30a1-\u30fa\u30fc]+$/.test(r.jp)) {
      const h = hira(r.jp);
      for (let i = 3; i < h.length - 1; i++)
        if (looseRomaji(kanaToHepburn(h.slice(0, i))) === looseRomaji(r.last)) {
          if (!jvSurKana.has(h.slice(0, i))) jvSurKana.set(h.slice(0, i), r.last);
          break;
        }
    } else if (/^[\u4e00-\u9fff々]{2}/.test(r.jp)) {
      const k2 = [...r.jp].slice(0, 2).join("");
      jvSurKanji.set(k2, [...new Set([...(jvSurKanji.get(k2) ?? []), r.last])]);
    }
  }
  for (const p of people) {
    if (p.split || latinName(p.kanji)) continue;
    const h = hira(p.kana.replace(/\s+/g, ""));
    if (h.length < 4) continue;
    const at = (i, sur, how) => {
      p.romaji = `${cap(sur.toLowerCase())} ${cap(kanaToHepburn(h.slice(i), p.kanji))}`;
      p.how = how;
      p.split = true;
    };
    const k2 = [...p.kanji].slice(0, 2).join("");
    for (const last of jvSurKanji.get(k2) ?? []) {
      const i = [...Array(h.length - 2).keys()]
        .map((x) => x + 2)
        .find((i) => looseRomaji(kanaToHepburn(h.slice(0, i), p.kanji)) === looseRomaji(last));
      if (i) {
        at(i, last, "นามสกุลจาก Javinizer คันจิตรง");
        break;
      }
    }
    if (p.split) continue;
    for (let i = h.length - 2; i >= 3; i--) {
      const last = jvSurKana.get(h.slice(0, i));
      if (last) {
        at(i, last, "นามสกุลจาก Javinizer คานะตรง");
        break;
      }
    }
  }
  console.log(`ตัวเดาจาก Javinizer นามสกุลคานะ ${jvSurKana.size} แบบ · คันจิสองตัวแรก ${jvSurKanji.size} แบบ`);
}
