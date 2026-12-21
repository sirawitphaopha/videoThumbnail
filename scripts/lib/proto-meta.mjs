// ชิ้นกลางของต้นแบบดึงคลังทดสอบ ข้อมูลเปล่าแบบเดียวกับ JavMeta และตัวช่วยแกะข้อความ (แยกจาก scripts/proto-720.mjs BUGS ข้อ 936)
export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const strip = (s) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .trim();
/** วันที่สิบตัว · เวลาแบบสากล (ลงท้าย Z) แปลงเป็นเวลาญี่ปุ่นก่อน FANZA ให้ 15:00Z ของวันก่อน = เที่ยงคืนญี่ปุ่น */
export const day = (s) => {
  const t = String(s ?? "");
  if (/T.*Z$/.test(t)) return new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  return t.replace(/\//g, "-").slice(0, 10);
};

/** ข้อมูลเปล่าแบบเดียวกับ JavMeta ของโปรแกรม */
export const blank = (code, source) => ({
  movieId: "",
  code,
  titleOrig: "",
  titleEn: "",
  releaseDate: "",
  studio: "",
  label: "",
  series: "",
  // ชื่ออังกฤษของค่าย ป้าย ซีรีส์ ข้อมูลหนังในโปรแกรมยังไม่มีช่องนี้ ต้นแบบเก็บเพิ่มไว้ทำตารางชื่อสองภาษา (BUGS ข้อ 931.3)
  studioEn: "",
  labelEn: "",
  seriesEn: "",
  director: "",
  actresses: [],
  tags: [],
  coverUrl: "",
  plot: "",
  runtime: "",
  rating: "",
  source,
  updatedAt: new Date().toISOString(),
  covers: [],
});
export const actress = (o) => ({ name: "", romaji: "", kanji: "", aliases: [], kunrei: "", thumb: "", kana: "", ...o });
export const between = (s, a, b) => {
  const i = s.indexOf(a);
  if (i < 0) return "";
  const j = s.indexOf(b, i + a.length);
  return j < 0 ? "" : s.slice(i + a.length, j);
};
export const links = (b) => [
  ...new Set([...b.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1])).filter(Boolean)),
];
