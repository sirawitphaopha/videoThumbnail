/* แผงตั้งค่าเสียงแบบขั้นสูง · การ์ดละช่อง คำอธิบาย ⓘ ขนาดที่คาด (มอคอัป docs/mockups/audio-merge.html CODECS adv TIPS)
   ชื่อการ์ดตรงกับค่าใน EncodeSpec.p ที่ฝั่ง Rust อ่าน (encode.rs build) · channels bits rate เป็นช่องของ EncodeSpec เอง
   ขนาดคิดจากความยาว จำนวนช่อง อัตราสุ่ม และความลึกบิตจริงของแทร็ก ไม่ใช่ตัวเลขสมมติของมอคอัป */
import { type Card, type CodecCards, type Opt, type Vals, optVal } from "./codec/core";
import { ALAC, APE, FLAC, TAK, WV } from "./codec/lossless";
import { AAC, AC3, MP3, OPUS } from "./codec/lossy";
import { type Codec } from "./codecs";

export { ABBR, ABBR_RE } from "./codec/abbr";
export { TIPS } from "./codec/cards";
export { optLabel, optVal, type Card, type SizeCtx, type Tip, type Vals } from "./codec/core";
export { aacKbps, advSize } from "./codec/size";

/** คำอธิบายกับการ์ดของตัวแปลงแต่ละตัว */
export const ADV: Record<Codec["id"], CodecCards> = {
  opus: OPUS,
  aac: AAC,
  mp3: MP3,
  ac3: AC3,
  flac: FLAC,
  alac: ALAC,
  wv: WV,
  ape: APE,
  tak: TAK,
};

/** การ์ดที่ตัวแปลงนี้มี และค่าตอนนี้ทำให้แสดง */
export function cardsFor(c: Codec["id"], eng: string, v: Vals): Card[] {
  const e = engOf(eng),
    ev = engVals(c, eng, v);
  return ADV[c].cards.filter((k) => (!k.eng || k.eng.includes(e)) && (!k.when || k.when(ev)));
}

const engOf = (eng: string) => (eng === "native" || eng === "qaac" || eng === "fdkaac" ? eng : "ffmpeg");
/** fdkaac ไม่มีโหมด TVBR CVBR ABR · ชุดค่าที่ตั้งเป็นระดับคุณภาพใช้ VBR ชุดที่ตั้งเป็นบิตเรตใช้ CBR บิตเรตเดียวกัน */
const FDK_MODE: Record<string, string> = { TVBR: "VBR", CVBR: "CBR", ABR: "CBR" };

/** ค่าของการ์ดตามที่ตัวแปลงนี้ใช้จริง ใช้ทั้งตอนเลือกการ์ดที่แสดงและตอนส่งค่าฝั่ง Rust (AUDIT ข้อ 16)
    โหมดที่ไม่อยู่ในตัวเลือกของการ์ดตัวแปลงนี้กลับเป็นค่าตั้งต้นของการ์ดนั้น · ช่องที่ตัวแปลงนี้ไม่มีการ์ดเลย (โหมดของ AAC ตอนใช้ ffmpeg) ไม่ใส่
    เดิมเลือกการ์ดจากค่าดิบ โหมด TVBR ของชุดค่าแบบง่ายซ่อนการ์ดบิตเรตของ ffmpeg ได้ 256 kbps ทุกชุด */
export function engVals(c: Codec["id"], eng: string, v: Vals): Vals {
  const e = engOf(eng),
    mine = ADV[c].cards.filter((k) => !k.eng || k.eng.includes(e));
  const out: Vals = { ...v };
  for (const k of ADV[c].cards) if (!mine.some((m) => m.key === k.key)) delete out[k.key];
  for (const k of mine) {
    // ปรับเฉพาะโหมด การ์ดอื่นบางใบ (จำนวนช่อง ความถี่) ใช้ตัวเลือกที่คิดตอนวาดจากต้นฉบับ ไม่ตรงกับ opts ในตาราง
    if (!k.opts || k.key !== "mode") continue;
    const cur = k.key in out ? out[k.key] : k.def;
    const raw = c === "aac" && e === "fdkaac" && k.key === "mode" ? (FDK_MODE[String(cur)] ?? cur) : cur;
    out[k.key] = k.opts.some((o) => optVal(o) === String(raw)) ? raw : k.def;
  }
  return out;
}

/** ค่าตั้งต้นของทุกการ์ดของชนิดนี้ (ทุกตัวแปลง) */
export function cardDefaults(c: Codec["id"]): Vals {
  const v: Vals = {};
  for (const k of ADV[c].cards) if (!(k.key in v)) v[k.key] = k.def;
  return v;
}

/** ค่าของการ์ดที่ใช้ได้จริง · ค่าที่ไม่อยู่ในตัวเลือกของการ์ด (เช่น โหมด TVBR ตอนเปลี่ยนเป็น fdkaac) กลับเป็นค่าตั้งต้นของการ์ดนั้น */
export function cardValue(k: Card, v: Vals, opts?: Opt[]): string | number {
  const x = v[k.key] ?? k.def;
  const list = opts ?? k.opts;
  if (list && !list.some((o) => optVal(o) === String(x))) return k.def;
  return x;
}
