// คิวคนที่จะค้นใน minnano-av ของตัวแปลงรุ่น 4 กับเลขนักแสดง DMM ของแต่ละคน (BUGS ข้อ 943.8 962 964 966)
// แยกจาก proto-720-names-v4.mjs ตอนไฟล์ยาวเกิน 450 บรรทัด เนื้อโค้ดเดิมทุกคำสั่ง (BUGS ข้อ 968)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { looseRomaji } from "../../src/lib/kana.ts";
import { loadJavinizer as loadJv } from "./proto-720-names-jv.mjs";

export const hira = (s) =>
  String(s ?? "").replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const flat = (s) => hira(s).replace(/\s+/g, "");
export const sameName = (a, b) => {
  const w = (s) =>
    String(s ?? "")
      .split(/\s+/)
      .map((x) => looseRomaji(x).replace(/ii/g, "i"))
      .sort()
      .join(" ");
  // ชื่อที่ไม่มีอักษรโรมัน (คันจิ คานะ) แปลงแล้วเป็นค่าว่าง ถ้าไม่ดักไว้ คันจิทุกชื่อในเรื่องเดียวกันจะนับเป็นคนเดียว
  // คิวจึงเก็บแค่ชื่อแรกของแต่ละเรื่อง ที่เหลือไม่เคยถูกค้น 62 คน (BUGS ข้อ 963 964) · ชื่อแบบนี้เทียบตรงตัวแทน
  const wa = w(a),
    wb = w(b);
  if (!wa || !wb) return String(a ?? "").trim() === String(b ?? "").trim() && Boolean(String(a ?? "").trim());
  return wa === wb;
};

/** คิวคนที่จะค้น all คือเอาทุกคน ไม่ใช่เฉพาะป้ายไม่มั่นใจ (ธง --all) */
export function buildQueue(dir, v3, all) {
  // ---------------------------------------------------------------- ① เลือกคน
  const queue = v3.persons
    .filter((q) => all || q.level !== "มั่นใจ")
    .map((q) => ({
      key: `${q.kanji}|${q.kana}`,
      want: q.kanji,
      kanji: q.kanji,
      kana: q.kana,
      v3: q,
      codes: [...(q.codes ?? [])],
    }));
  // เรื่องที่ไม่มีคำอ่านคานะ ค้นด้วยชื่อที่เว็บอื่นให้ คันจิก่อน ไม่มีใช้ชื่อโรมัน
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

  const jvAll = loadJv();
  /** ชื่อโรมันที่รู้ของคันจินั้น จากนักแสดงในทุกเว็บที่ให้ทั้งสองแบบ กับตาราง Javinizer */
  const romanCache = new Map();
  function romansOf(kanji) {
    if (romanCache.has(kanji)) return romanCache.get(kanji);
    const out = jvAll.filter((r) => r.jp === kanji).map((r) => r.full);
    for (const site of SITES)
      for (const m of lines[site]?.values() ?? [])
        for (const a of m.actresses ?? []) if (a.kanji === kanji && a.romaji) out.push(a.romaji);
    romanCache.set(kanji, out);
    return out;
  }
  for (const code of v3.noKana ?? []) {
    const acts = SITES.flatMap((s) => lines[s]?.get(code)?.actresses ?? []);
    const names = new Map();
    // คันจิก่อน ทุกเว็บ แล้วค่อยชื่อโรมันที่ยังจับคู่กับคันจิไม่ได้ (libredmm Jav321 ให้คันจิ r18.dev ให้โรมัน BUGS ข้อ 964)
    const jp = (x) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(x ?? "");
    const kanjiOf = (a) => [a.kanji, a.name, a.romaji].find(jp) ?? "";
    const romajiOf = (a) => [a.romaji, a.name].find((x) => x && !jp(x)) ?? "";
    for (const a of [...acts].sort((x, y) => Number(Boolean(kanjiOf(y))) - Number(Boolean(kanjiOf(x))))) {
      const kanji = kanjiOf(a),
        romaji = romajiOf(a);
      const want = kanji || romaji;
      if (!want) continue;
      // ชื่อโรมันของคนที่มีคันจิอยู่แล้วในเรื่องนี้ ไม่ต้องค้นซ้ำ จับคู่ด้วยชื่อโรมันที่เว็บเดียวกันให้คู่กับคันจิ หรือตาราง Javinizer
      const pairedTo = !kanji && [...names.keys()].find((k) => jp(k) && romansOf(k).some((r) => sameName(r, romaji)));
      if (pairedTo) continue;
      if (![...names.keys()].some((k) => sameName(k, want))) names.set(want, a);
    }
    // คนที่แปลงได้แล้วในรุ่น 3 (ชื่อตรงเสียง หรือคันจิตรง) ไม่ต้องดึงซ้ำ · หนังรวมฉาก DVAJ มีนักแสดงเรื่องละ 16 ถึง 31 คน
    const known = (w) => v3.persons.some((q) => q.kanji === w || q.romajis.some((r) => sameName(r, w)));
    // คนเดียวกันอยู่หลายเรื่อง จดรหัสหนังทุกเรื่องไว้จับคู่กับคลัง (พี่กัน "มันจะได้จับคู่หนังได้" BUGS ข้อ 962)
    for (const [want] of names) {
      if (known(want)) continue;
      const had = queue.find((q) => q.want === want);
      if (had) had.codes = [...new Set([...(had.codes ?? []), code])];
      else queue.push({ key: `ไม่มีคานะ|${code}|${want}`, want, kanji: "", kana: "", code, codes: [code] });
    }
  }
  // ---------------------------------------------------------------- เลขนักแสดง DMM ของแต่ละคนในคิว (พี่กัน "เขียนระบบเลขเอาไว้จับคู่ด้วย" BUGS ข้อ 966)
  // เลขเดียวกันทุกเว็บ (r18.dev libredmm Jav321) และหน้ามินนาโนลิงก์ไปหน้า DMM ด้วยเลขเดียวกัน · เปลี่ยนชื่อแล้ว DMM ออกเลขใหม่
  const bareName = (x) =>
    String(x ?? "")
      .replace(/[（(].*$/, "")
      .trim();
  const isJpName = (x) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(x ?? "");
  function idsOf(q) {
    const out = new Set();
    const want = bareName(q.kanji || q.want);
    for (const code of q.codes ?? [])
      for (const site of SITES)
        for (const a of lines[site]?.get(code)?.actresses ?? []) {
          if (!a.dmmId) continue;
          const names = [a.kanji, a.name].map(bareName);
          if ((isJpName(want) && names.includes(want)) || (!isJpName(want) && sameName(a.romaji || a.name, want)))
            out.add(a.dmmId);
        }
    return [...out];
  }
  for (const q of queue) q.dmmIds = idsOf(q);
  // คนเดียวกันอยู่ในคิวสองแถว (คันจิแถวหนึ่ง โรมันอีกแถว) เลขตรงกันรวมเป็นแถวเดียว เก็บแถวที่เป็นคันจิ รวมรหัสหนัง
  const byId = new Map();
  // วนบนสำเนา ในวนรอบลบแถวที่เลขซ้ำออกจาก queue ถ้าวนตัวจริงจะข้ามแถว (BUGS ข้อ 968)
  for (const q of queue.slice()) {
    const firstId = q.dmmIds.find((id) => byId.has(id));
    if (firstId === undefined) {
      for (const id of q.dmmIds) byId.set(id, q);
      continue;
    }
    const keep = byId.get(firstId);
    const [stay, drop] = isJpName(keep.want) || !isJpName(q.want) ? [keep, q] : [q, keep];
    stay.codes = [...new Set([...(stay.codes ?? []), ...(drop.codes ?? [])])];
    stay.dmmIds = [...new Set([...stay.dmmIds, ...drop.dmmIds])];
    stay.mergedFrom = [...(stay.mergedFrom ?? []), drop.want];
    queue.splice(queue.indexOf(drop), 1);
    for (const id of stay.dmmIds) byId.set(id, stay);
  }
  console.log(
    `มีเลข DMM ${queue.filter((q) => q.dmmIds.length).length} คน · รวมแถวที่เลขซ้ำ ${queue.filter((q) => q.mergedFrom).length} คน`,
  );
  return queue;
}
