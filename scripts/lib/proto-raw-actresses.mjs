// อ่านนักแสดงจากของดิบที่เว็บส่งมาจริง แปลงเป็นรูปเดียวกัน { id img kanji kana romaji } (BUGS ข้อ 965)
// ใช้ร่วมกันระหว่างตาราง csv เทียบมินนาโน กับตัวเติมช่องที่ตัวอ่านเดิมทิ้งไป
// FANZA ให้คันจิ คานะ รูป · r18.dev ให้เลขประจำตัว รูป โรมัน คันจิ คานะ · libredmm ให้เลขประจำตัว รูป คันจิ คานะ · Jav321 ให้เลขประจำตัว คันจิ
// ชื่อไฟล์รูปของ DMM เป็นโรมันแบบคุนเร นามสกุลก่อน (natume_iroha) และเหมือนกันทุกเว็บ

/** ชื่อไฟล์รูปไม่รวมนามสกุลไฟล์ ใช้จับคนเดียวกันข้ามเว็บ */
export const imgKey = (u) => /\/([a-z0-9_]+)\.jpg/i.exec(u ?? "")?.[1]?.toLowerCase() ?? "";

const parse = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
/** libredmm ซ้อนรายชื่อนักแสดงไว้ลึกหลายชั้น ไล่หาทุกชั้น */
const deepActresses = (o) => {
  const out = [];
  const walk = (x, d) => {
    if (!x || typeof x !== "object" || d > 6) return;
    for (const [k, v] of Object.entries(x))
      if (k === "actresses" && Array.isArray(v)) out.push(...v);
      else walk(v, d + 1);
  };
  walk(o, 0);
  return out;
};

const READ = {
  FANZA: (t) =>
    (parse(t)?.data?.ppvContent?.actresses ?? []).map((a) => ({
      img: imgKey(a.imageUrl),
      kanji: a.name ?? "",
      kana: a.nameRuby ?? "",
    })),
  "r18.dev": (t) =>
    (parse(t)?.actresses ?? []).map((a) => ({
      id: a.id,
      img: imgKey(a.image_url),
      kanji: a.name_kanji ?? "",
      kana: a.name_kana ?? "",
      romaji: a.name_romaji ?? a.name ?? "",
    })),
  libredmm: (t) =>
    deepActresses(parse(t)).map((a) => ({
      id: a.id,
      img: imgKey(a.image_url),
      kanji: a.name ?? "",
      kana: a.ruby ?? "",
    })),
  Jav321: (t) => {
    const seen = new Map();
    for (const m of t.matchAll(/href="\/star\/(\d+)\/\d+"[^>]*>([^<]+)</g))
      if (!seen.has(m[1])) seen.set(m[1], { id: Number(m[1]), kanji: m[2].trim() });
    return [...seen.values()];
  },
};

/** นักแสดงทุกคนในของดิบของเว็บนั้น เว็บที่ไม่รู้จักคืนรายการว่าง */
export const readRaw = (site, text) => READ[site]?.(String(text ?? "")) ?? [];
