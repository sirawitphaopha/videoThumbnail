// เฟรมเดียวกันที่เก็บภาพไว้จากหลายไฟล์ ต้นฉบับ ไฟล์ที่แปลง ฉากที่ตัด (BUGS ข้อ 1150 · รายงานข้อ 14.10.7)
// เรื่องแรกของทั้งสองคลังมีไฟล์ที่แปลงเป็นสามสิบเฟรมต่อวินาที กับฉากที่ตัดตั้งแต่วินาทีที่สี่ เลขเฟรมจึงไม่ตรงกันสักไฟล์
import { ADULT_DIR, SECRET, gallerySim, sceneList } from "./sim.mjs";

// เฟรมเรตของหนังจริงไม่ใช่ 24 พอดี เลขเฟรมเทียบเท่าขยับตอนตารางเฟรมมาถึง
const RATE = { film: 24000 / 1001, encoded: 30000 / 1001 },
  CUT_FROM = 4,
  /** เฟรมแรกของฉากอยู่ที่เฟรมนี้ของต้นฉบับ */
  CUT_AT = 96,
  /** ภาพหกภาพของเรื่องหลักในหน้าจำลอง */
  MOMENTS = [0, 1, 2, 3, 4, 5].map((i) => 100 + i * 48),
  /** เฟรมที่เก็บจากไฟล์ที่แปลงไฟล์เดียว */
  ALONE = 999;
const pathOf = (name, adult) => `${adult ? ADULT_DIR : "D:\\หนัง"}\\${name}.mkv`;
const kin = [false, true].map((adult) => {
  const source = `${adult ? SECRET : "เปิด"} 1`;
  return { adult, source, encoded: `${source} แปลง`, cut: `${source} ฉาก` };
});
/** ไฟล์ในคลังปกติที่แปลงมาจากเรื่องของคลังผู้ใหญ่ ชื่อต้นฉบับต้องไม่ขึ้นจอ */
const STRAY = "ไฟล์ยืม";

const more = [
  ...kin.flatMap(({ adult, encoded, cut }) => [
    { name: encoded, adult, fps: RATE.encoded, shots: [...MOMENTS.map((n) => (n * 5) / 4), ALONE] },
    { name: cut, adult, fps: RATE.film, shots: MOMENTS.map((n) => n - CUT_AT) },
  ]),
  { name: STRAY, adult: false, fps: RATE.film, shots: MOMENTS },
];
/** หนึ่งเฟรมมีภาพจากสามไฟล์ */
export const FILES = 3;
/** กดเฟรมละภาพเดียวแล้วหายไปกี่ภาพต่อคลัง */
export const HIDDEN = MOMENTS.length * (FILES - 1);
export const KIN = kin;

/** ฉากของเรื่องแรกตัดเป็นไฟล์ไว้แล้ว */
export const familyScenes = () =>
  sceneList().map((s) => {
    const own = kin.find((k) => s.key.endsWith("0") && k.adult === s.adult);
    if (!own) return s;
    const file = {
      path: pathOf(own.cut, own.adult),
      copy: true,
      from: CUT_FROM,
      to: 20,
      frames: [CUT_AT, 479],
      bytes: 1,
      at: 1,
    };
    return { ...s, files: [file] };
  });

/** รันในหน้าเว็บ ชั้นไฟล์ที่แปลงกับตารางเฟรม */
function install(encoded, rates) {
  window.__simMore = {
    ...window.__simMore,
    venc_shelf: ({ adult }) => ({ items: encoded.filter((e) => e.adult === adult), broken: null }),
    // หน้าเทียบเฟรมไม่ได้จำลอง ดูแค่ว่าสั่งเปิดไฟล์ไหน
    cmp_open: () => {
      throw "หน้าจำลองนี้ไม่มีหน้าเทียบเฟรม";
    },
    // อ่านจากไฟล์จริงใช้เวลา ภาพขึ้นจอก่อนรู้เฟรมเรต
    vid_table: async ({ movie }) => {
      await new Promise((done) => setTimeout(done, 700));
      const fps = rates[movie] ?? 24000 / 1001;
      return {
        times: Array.from({ length: 3000 }, (_, i) => (i * 1000) / fps),
        keys: [0],
        base: 0,
        start: 0,
        fps,
        duration: 3000 / fps,
      };
    },
  };
}
export async function familySim(page, gal) {
  await gallerySim(page, { ...gal, more });
  const from = (id, path, src, adult) => ({
    id,
    path,
    src,
    adult,
    at: 5,
    cut: false,
    title: src,
    here: true,
    srcHere: true,
  });
  const encoded = [
    ...kin.map((k) => from(`e${k.adult}`, pathOf(k.encoded, k.adult), pathOf(k.source, k.adult), k.adult)),
    from("stray", pathOf(STRAY, false), pathOf(`${SECRET} 1`, true), false),
  ];
  const rates = Object.fromEntries(more.map((m) => [pathOf(m.name, m.adult), m.fps]));
  await page.addInitScript({ content: `(${install})(${JSON.stringify(encoded)}, ${JSON.stringify(rates)});` });
}
