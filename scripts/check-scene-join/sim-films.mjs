// หนังกับฉากตัวอย่างของ Rust จำลองชั้นตัดและรวมฉาก (แผน encode ชั้น 2.5) · ข้อมูลอย่างเดียว ตัวคำสั่งอยู่ sim-commands.mjs
// สองเรื่องขนาดภาพไม่เท่ากัน ต่อตรง ๆ ข้ามเรื่องไม่ได้ · ฉากของเรื่องแรกใช้ชุดเดียวกับตัวตรวจหน้าฉาก
import { FILM, kinds } from "../check-scene/sim.mjs";

/** สิ่งที่ต้องตรงกันทุกฉากจึงต่อตรง ๆ ได้ ข้อตกลง 2.5 หัวข้อ 2 · ลำดับนี้คือลำดับที่บอกเหตุผล */
export const NAMES = {
  codec: "ชนิดภาพ",
  profile: "โปรไฟล์",
  size: "ขนาดภาพ",
  sar: "สัดส่วนจุดภาพ",
  chroma: "ความละเอียดสี",
  fps: "เฟรมเรต",
  bits: "ความลึกสี",
  color: "ป้ายสี",
  hdr: "HDR",
  head: "ค่าหัวของตัวเข้ารหัส",
  audioCount: "จำนวนแทร็กเสียง",
  audio: "ชนิดเสียง",
  subCount: "จำนวนแทร็กซับ",
  subs: "ชนิดซับ",
};
const TRAITS = {
  codec: "H.264",
  profile: "High",
  size: "1920 × 1080",
  sar: "1:1",
  chroma: "4:2:0",
  fps: "24 fps",
  bits: "8 บิต",
  color: "BT.709",
  hdr: "ไม่มี",
  head: "ชุดที่ 1",
  audioCount: "2",
  audio: "FLAC 5.1 กับ AAC 2.0",
  subCount: "2",
  subs: "ASS กับ SRT",
};
/** ต่างจากฉากแรกข้อเดียวทีละข้อ ใส่ให้ฉากไหนก็ได้ผ่าน window.__join.odd = { over: ODD.size } */
export const ODD = {
  codec: { codec: "H.265" },
  profile: { profile: "High 10" },
  size: { size: "3840 × 2160" },
  sar: { sar: "4:3" },
  chroma: { chroma: "4:4:4" },
  fps: { fps: "29.97 fps" },
  bits: { bits: "10 บิต" },
  color: { color: "BT.2020" },
  hdr: { hdr: "HDR10" },
  head: { head: "ชุดที่ 2" },
  audioCount: { audioCount: "1" },
  audio: { audio: "AC-3 5.1 กับ AAC 2.0" },
  subCount: { subCount: "0" },
  subs: { subs: "PGS กับ SRT" },
};

export const HARBOR = { path: "D:\\หนัง\\Harbor Lights (2021).mkv", title: "Harbor Lights (2021)" };
/** keyEvery ห่างกันกี่เฟรมต่อหนึ่งคีย์เฟรม · keys คีย์เฟรมที่แทรกเพิ่ม 959 ชิดกับ 960 แบบที่เจอในไฟล์เทสจริง */
export const FILMS = [
  { path: FILM.path, title: "ดาวเหนือ (2023)", keyEvery: 240, keys: [959], traits: TRAITS },
  { ...HARBOR, keyEvery: 48, keys: [], traits: { ...TRAITS, size: "3840 × 2160" } },
];

/** ฉากของเรื่องที่สอง */
export const harbor = () =>
  [
    { key: "pier", a: 480, b: 600, name: "ไฟท่าเรือ", tags: ["ทะเล"] },
    { key: "fog", a: 1210, b: 1234, name: "หมอกลง" },
  ].map((s) => ({ ...s, ...HARBOR }));
export const both = () => [...kinds(), ...harbor()];

/** สี่ฉากสั้น ฉากละหนึ่งวินาที ไว้เล่นต่อกันให้จบเร็ว */
export const brief = () => [
  { key: "one", a: 240, b: 264, name: "หนึ่ง" },
  { key: "two", a: 960, b: 984, name: "สอง" },
  { key: "gone", a: 480, b: 504, name: "ไฟท่าเรือ", ...HARBOR },
  { key: "three", a: 1440, b: 1464, name: "สาม" },
];

/** รายการเสมือนที่บันทึกไว้ก่อน · fade วินาที 0 คือไม่ทำ */
export const listOf = (id, name, scenes, fade = 0) => ({
  id,
  name,
  made: Date.UTC(2026, 11, 21),
  scenes,
  joins: scenes.slice(1).map(() => ({ fade, curve: "tri" })),
});
