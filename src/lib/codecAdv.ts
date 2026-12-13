/* แผงตั้งค่าเสียงแบบขั้นสูง · การ์ดละช่อง คำอธิบาย ⓘ ขนาดที่คาด (มอคอัป docs/mockups/audio-merge.html CODECS adv TIPS)
   ชื่อการ์ดตรงกับค่าใน EncodeSpec.p ที่ฝั่ง Rust อ่าน (encode.rs build) · channels bits rate เป็นช่องของ EncodeSpec เอง
   ขนาดคิดจากความยาว จำนวนช่อง อัตราสุ่ม และความลึกบิตจริงของแทร็ก ไม่ใช่ตัวเลขสมมติของมอคอัป */
import type { Codec } from "./codecs";
import { fillTip, tip } from "./tips";

/** คำอธิบายในกล่อง ⓘ · w คืออะไร · o ปรับแบบนี้ได้อะไร [ชื่อ ได้อะไร ข้อดี ข้อเสีย] · p ข้อดี · c ข้อเสีย · r แนะนำ */
/** id กับ title มาจากทะเบียนหมายเหตุ src/lib/tips (BUGS ข้อ 490) title ในทะเบียนชนะหัวกล่องที่หน้าส่งมา */
export type Tip = { w: string; o?: [string, string, string, string][]; p?: string; c?: string; r?: string; id?: string; title?: string; vals?: Record<string, unknown> };
export type Vals = Record<string, string | number>;
/** สิ่งที่ใช้คิดขนาด · secs ความยาวหลังเปลี่ยนความเร็ว · ch ช่องในไฟล์ใหม่ · rate อัตราสุ่มใหม่ · bits ความลึกบิตที่ตัวแปลงได้รับ */
export type SizeCtx = { secs: number; ch: number; rate: number; bits: number };
type Opt = string | [string, string];
export type Card = {
  key: string;
  label: string;
  kind: "step" | "seg" | "dd";
  def: string | number;
  stops?: number[]; unit?: string; free?: [number, number]; major?: number[]; pre?: string; signed?: boolean; snap?: boolean;
  opts?: Opt[];
  note: string;
  tip: Tip;
  /** ฟังก์ชัน = ขนาดทั้งแทร็กเป็นไบต์ · ข้อความ = บอกผลต่อขนาดแบบคงที่ · ไม่มี = ไม่เปลี่ยนขนาดไฟล์ */
  size?: ((v: Vals, x: SizeCtx) => number) | string;
  /** ตัวแปลงที่มีช่องนี้ · ไม่ระบุ = ทุกตัว */
  eng?: string[];
  /** แสดงเมื่อ เช่น การ์ด TVBR quality เฉพาะโหมด TVBR */
  when?: (v: Vals) => boolean;
};

export const optVal = (o: Opt) => (typeof o === "string" ? o : o[0]);
export const optLabel = (o: Opt) => (typeof o === "string" ? o : o[1]);
const ints = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const num = (v: string | number | undefined, d: number) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

/* ---------- ขนาด ---------- */
const kbpsSize = (k: number, x: SizeCtx) => x.secs * k * 125;
const raw = (x: SizeCtx) => x.secs * x.rate * x.ch * (x.bits / 8);
/** AAC TVBR สเตอริโอ ราว kbps ต่อระดับ (มอคอัป AAC_Q) · หลายช่องคูณตามช่อง 5.1 ราว 1.87 เท่า */
const AAC_Q: Record<number, number> = { 0: 40, 9: 45, 18: 55, 27: 65, 36: 75, 45: 90, 54: 100, 63: 115, 73: 130, 82: 165, 91: 190, 100: 225, 109: 250, 118: 285, 127: 320 };
const aacCh = (ch: number) => (ch <= 2 ? ch / 2 : 1.87 * ch / 6);
const aacTvbrKbps = (q: number, ch: number) => {
  const k = Object.keys(AAC_Q).map(Number).reduce((b, s) => (Math.abs(s - q) < Math.abs(b - q) ? s : b), 91);
  return Math.round(AAC_Q[k] * aacCh(ch));
};
/** fdkaac VBR 1–5 ราว kbps ต่อช่อง */
const FDK_VBR = [0, 28, 36, 52, 68, 104];
/** LAME V0–V9 ราว kbps สเตอริโอ (มอคอัป MP3_V) */
const MP3_V = [245, 225, 190, 175, 165, 130, 115, 100, 85, 65];
/** FLAC Level 0–8 เปอร์เซ็นต์ของเสียงดิบ (มอคอัป FLAC_P) */
const FLAC_P = [60, 58.5, 58, 56.5, 55.5, 55, 54.8, 54, 53];
const WV_P: Record<string, number> = { Fast: 58, Normal: 55, High: 54, "Very High": 53 };
const wvSize = (v: Vals, x: SizeCtx) => raw(x) * (WV_P[String(v.mode)] ?? 55) / 100 * (1 - 0.004 * num(v.extra, 0));
/** ALAC เปอร์เซ็นต์ของเสียงดิบ (ราว FLAC ระดับ 2–3) · โหมดเร็วใหญ่ขึ้นราว 24% (ลองจริง 10 พ.ย. 2569 refalac 3.07 เพลงทดสอบ 4.9 เป็น 6.1 MB) */
const alacSize = (v: Vals, x: SizeCtx) => raw(x) * (v.speed === "Fast" ? 69 : 56) / 100;
/** Monkey's Audio กับ TAK เปอร์เซ็นต์ของเสียงดิบ (ค่าประมาณจากผลเทียบของผู้ทำ · ของจริงขึ้นกับเพลง) */
const APE_P: Record<string, number> = { Fast: 57, Normal: 54, High: 53, "Extra High": 52, Insane: 51.5 };
const apeSize = (v: Vals, x: SizeCtx) => raw(x) * (APE_P[String(v.level)] ?? 54) / 100;
const takSize = (v: Vals, x: SizeCtx) => raw(x) * (56 - num(v.preset, 2)) / 100 * (v.eval === "Max" ? 0.99 : v.eval === "Extra" ? 0.995 : 1);

/** บิตเรตเฉลี่ยที่คาดของ AAC ตามตัวแปลงกับโหมด (ใช้แสดงในการ์ดด้วย) */
export function aacKbps(v: Vals, eng: string, ch: number): number {
  if (eng === "qaac" && (v.mode ?? "TVBR") === "TVBR") return aacTvbrKbps(num(v.tvbr, 91), ch);
  if (eng === "fdkaac" && (v.mode ?? "VBR") === "VBR") return FDK_VBR[Math.min(5, Math.max(1, num(v.vbr, 5)))] * ch;
  return num(v.bitrate, 256);
}
const mp3Kbps = (v: Vals) => (v.mode ?? "VBR") === "VBR" ? MP3_V[Math.min(9, Math.max(0, num(v.vbrq, 2)))] * (v.stereo === "Mono" ? 0.6 : 1) : num(v.bitrate, 192);

/** ขนาดทั้งแทร็กตามค่าในการ์ด เป็นไบต์ */
export function advSize(c: Codec["id"], eng: string, v: Vals, x: SizeCtx): number {
  switch (c) {
    case "opus": case "ac3": return kbpsSize(num(v.bitrate, 256), x);
    case "aac": return kbpsSize(aacKbps(v, eng, x.ch), x);
    case "mp3": return kbpsSize(mp3Kbps(v), x);
    case "flac": return raw(x) * FLAC_P[Math.min(8, Math.max(0, num(v.level, 5)))] / 100;
    case "alac": return alacSize(v, x);
    case "wv": return wvSize(v, x);
    case "ape": return apeSize(v, x);
    case "tak": return takSize(v, x);
  }
}

/* ---------- คำอธิบายที่ใช้หลายที่ ---------- */
export const TIPS: Record<string, Tip> = {
  codec: tip("codecAdv.TIPS.codec"),
  lossy: tip("codecAdv.TIPS.lossy"),
  lossless: tip("codecAdv.TIPS.lossless"),
  engine: tip("codecAdv.TIPS.engine"),
  mode: tip("codecAdv.TIPS.mode"),
  gain: tip("codecAdv.TIPS.gain"),
  loud: tip("codecAdv.TIPS.loud"),
  speed: tip("codecAdv.TIPS.speed"),
  // ข้อ 29 · พี่กันเคาะ 8 พ.ย. 2569 ให้มีให้เลือก ค่าตั้งต้นคืนระดับเสียง
  pitch: tip("codecAdv.TIPS.pitch"),
  cmd: tip("codecAdv.TIPS.cmd"),
};

const TIP_CH: Tip = tip("codecAdv.TIP_CH");
const TIP_VERIFY: Tip = tip("codecAdv.TIP_VERIFY");
const TIP_BD: Tip = tip("codecAdv.TIP_BD");
const TIP_SR: Tip = tip("codecAdv.TIP_SR");
const TIP_LOWPASS = (who: string): Tip => (fillTip(tip("codecAdv.TIP_LOWPASS"), { who }));

/* ---------- การ์ดของแต่ละชนิด ---------- */
const CH_CARD = (note: string, size: string): Card => ({ key: "channels", label: "Channels", kind: "dd", def: "src", note, tip: TIP_CH, size });
const BITS: Card = { key: "bits", label: "Bit depth", kind: "seg", def: "src", opts: [["src", "ตามต้นฉบับ"], ["16", "16-bit"], ["24", "24-bit"]], note: "ความลึกบิตของเสียง ถ้าลดบิตลงไฟล์จะไม่ใช่แบบไม่เสียคุณภาพอีกต่อไป", tip: TIP_BD, size: "16-bit เล็กกว่า 24-bit ราวหนึ่งในสาม" };
const RATE: Card = { key: "rate", label: "Sample rate", kind: "dd", def: "src", note: "อัตราสุ่มเสียง เปลี่ยนแล้วต้องคำนวณใหม่", tip: TIP_SR, size: "ลด 48 เป็น 44.1 kHz เล็กลงราว 8%" };
const VERIFY = (def: string): Card => ({ key: "verify", label: "Verify", kind: "seg", def, opts: ["On", "Off"], note: "ถอดกลับมาเทียบทุกตัวอย่างเสียงหลังบีบ", tip: TIP_VERIFY, eng: ["native"] });
const LOWPASS = (who: string, eng?: string[]): Card => ({ key: "lowpass", label: "Lowpass", kind: "dd", def: "Auto",
  opts: [["Auto", "Auto"], ["20000", "20 kHz"], ["19000", "19 kHz"], ["18000", "18 kHz"], ["17000", "17 kHz"], ["16000", "16 kHz"]],
  note: `ความถี่สูงสุดที่เก็บไว้ เสียงที่สูงกว่านี้ถูกตัดทิ้งเพื่อประหยัดบิต ปกติ ${who} ตั้งให้เองตามคุณภาพ`, tip: TIP_LOWPASS(who), size: "ตั้งต่ำลง ไฟล์เล็กลงเล็กน้อยในโหมดแปรผัน", eng });

const isTvbr = (v: Vals) => (v.mode ?? "TVBR") === "TVBR";

export const ADV: Record<Codec["id"], { tip: Tip; cards: Card[] }> = {
  opus: {
    tip: tip("codecAdv.opus"),
    cards: [
      { key: "bitrate", label: "Bitrate", kind: "step", def: 256, stops: [6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160, 192, 256, 320, 384, 448, 512], unit: "kbps", free: [6, 512], major: [6, 64, 128, 192, 256, 320, 384, 512],
        note: "ตั้งได้ 6–512 kbps โดยนับรวมทุกช่อง ผู้ทำแนะนำว่าเสียง 5.1 ch ควรใช้ราว 256–384 kbps",
        tip: tip("codecAdv.opus.bitrate"),
        size: (v, x) => kbpsSize(num(v.bitrate, 256), x) },
      { key: "mode", label: "Bitrate mode", kind: "seg", def: "VBR", opts: ["VBR", "Constrained VBR", "Hard CBR"], note: "VBR บิตเรตแปรผันตามเสียง ได้เสียงดีที่สุดเมื่อขนาดเท่ากัน ส่วน CBR บิตเรตคงที่ เหมาะกับการส่งสด",
        tip: tip("codecAdv.opus.mode"),
        size: "ใกล้เคียงกันทุกแบบ ตามบิตเรตที่ตั้ง" },
      { key: "comp", label: "Complexity", kind: "step", def: 10, stops: ints(0, 10), note: "ความละเอียดในการคำนวณ ตั้งได้ 0–10 ค่ายิ่งสูงยิ่งแปลงช้าแต่เสียงดีขึ้น ค่าตั้งต้นคือ 10",
        tip: tip("codecAdv.opus.comp") },
      { key: "framesize", label: "Frame size", kind: "seg", def: "20", opts: [["2.5", "2.5"], ["5", "5"], ["10", "10"], ["20", "20"], ["40", "40"], ["60", "60 ms"]], note: "ความยาวของเสียงแต่ละก้อน ค่าตั้งต้นคือ 20 ms ก้อนเล็กเสียงหน่วงน้อย ส่วนก้อนใหญ่ไฟล์ประหยัดขึ้นเล็กน้อย",
        tip: tip("codecAdv.opus.framesize"),
        size: "แทบไม่เปลี่ยน" },
      { key: "tune", label: "Tuning", kind: "seg", def: "Auto", opts: ["Auto", "Music", "Speech"], note: "บอกตัวแปลงว่าเสียงเป็นเพลงหรือเสียงพูด",
        tip: tip("codecAdv.opus.tune") },
      CH_CARD("จำนวนช่อง ลดเป็น 2.0 ch หรือช่องเดียวได้", "บิตเรตรวมทุกช่องคงเดิม ขนาดไม่เปลี่ยน"),
    ],
  },
  aac: {
    tip: tip("codecAdv.aac"),
    cards: [
      { key: "mode", label: "Mode", kind: "seg", def: "TVBR", opts: ["TVBR", "CVBR", "ABR", "CBR"], eng: ["qaac"], note: "TVBR ตั้งเป็นระดับคุณภาพและเป็นโหมดที่ Apple แนะนำ ส่วน CVBR ABR และ CBR ตั้งเป็นบิตเรตและใช้กับ HE-AAC ได้ แต่ผู้ทำ qaac แจ้งว่า CBR กับไฟล์ของ Apple รุ่น 7.9.8 ขึ้นไปทำให้เสียงผิดเพี้ยนเป็นช่วง ๆ",
        tip: tip("codecAdv.aac.mode"),
        size: "ตามการ์ด TVBR quality หรือ Bitrate" },
      { key: "mode", label: "Mode", kind: "seg", def: "VBR", opts: ["VBR", "CBR"], eng: ["fdkaac"], note: "VBR ตั้งเป็นระดับ 1–5 ส่วน CBR ตั้งเป็นบิตเรต",
        tip: tip("codecAdv.aac.mode"), size: "ตามการ์ด VBR mode หรือ Bitrate" },
      { key: "tvbr", label: "TVBR quality", kind: "step", def: 91, stops: [0, 9, 18, 27, 36, 45, 54, 63, 73, 82, 91, 100, 109, 118, 127], free: [0, 127], snap: true, major: [0, 27, 54, 82, 91, 109, 127], eng: ["qaac"], when: isTvbr,
        note: "ตั้งได้ระดับ 0–127 ระดับ 91 ใกล้ต้นฉบับมาก และระดับ 109 แทบแยกจากต้นฉบับไม่ออก ตัวแปลงจะปัดเป็นขั้นละราว 9 ระดับ",
        tip: tip("codecAdv.aac.tvbr"),
        size: (v, x) => kbpsSize(aacTvbrKbps(num(v.tvbr, 91), x.ch), x) },
      { key: "vbr", label: "VBR mode", kind: "step", def: 5, stops: ints(1, 5), eng: ["fdkaac"], when: (v) => (v.mode ?? "VBR") === "VBR", note: "ระดับ 1 ไฟล์เล็กที่สุด ระดับ 5 เสียงดีที่สุด คิดเป็นราว 32 ถึง 104 kbps ต่อช่อง",
        tip: tip("codecAdv.aac.vbr"),
        size: (v, x) => kbpsSize(FDK_VBR[num(v.vbr, 5)] * x.ch, x) },
      { key: "bitrate", label: "Bitrate", kind: "step", def: 256, stops: [32, 48, 64, 80, 96, 128, 160, 192, 224, 256, 320, 384, 448, 512], unit: "kbps", free: [16, 640], major: [32, 96, 160, 256, 384, 512],
        when: (v) => v.mode !== "TVBR" && v.mode !== "VBR", note: "บิตเรตรวมทุกช่อง เสียง 2.0 ch ใช้ราว 160–256 kbps และเสียง 5.1 ch ใช้ราว 384–512 kbps",
        tip: tip("codecAdv.aac.bitrate"),
        size: (v, x) => kbpsSize(num(v.bitrate, 256), x) },
      { key: "profile", label: "Profile", kind: "seg", def: "AAC-LC", opts: ["AAC-LC", "HE-AAC"], eng: ["qaac", "fdkaac"], when: (v) => v.mode !== "TVBR" || false,
        note: "AAC-LC ใช้ทั่วไป ส่วน HE-AAC เหมาะกับบิตเรตต่ำหรือเสียงพูด แต่ใช้กับ TVBR ไม่ได้",
        tip: tip("codecAdv.aac.profile"),
        size: "HE-AAC ใช้กับบิตเรตต่ำ ไฟล์เล็กตามบิตเรตที่ตั้ง" },
      { key: "quality", label: "Encoder quality", kind: "seg", def: "2", opts: ["0", "1", "2"], eng: ["qaac"], note: "ความละเอียดในการคำนวณ 0 เร็วที่สุด และ 2 เสียงดีที่สุดซึ่งเป็นค่าตั้งต้น",
        tip: tip("codecAdv.aac.quality") },
      LOWPASS("ตัวแปลง"),
      CH_CARD("จำนวนช่อง ลดเป็น 2.0 ch ได้", "ลดเป็น 2.0 ch เล็กลงราวครึ่งในโหมด TVBR"),
    ],
  },
  mp3: {
    tip: tip("codecAdv.mp3"),
    cards: [
      { key: "mode", label: "Mode", kind: "seg", def: "VBR", opts: ["VBR", "ABR", "CBR"], note: "VBR บิตเรตแปรผัน ได้เสียงดีสุดที่ขนาดเท่ากัน",
        tip: tip("codecAdv.mp3.mode"),
        size: "ตามการ์ด VBR quality หรือ Bitrate" },
      { key: "vbrq", label: "VBR quality", kind: "step", def: 2, stops: ints(0, 9), pre: "V", when: (v) => (v.mode ?? "VBR") === "VBR", note: "V0 เสียงดีที่สุด V9 ไฟล์เล็กที่สุด ค่าที่นิยมคือ V2",
        tip: tip("codecAdv.mp3.vbrq"),
        size: (v, x) => kbpsSize(mp3Kbps(v), x) },
      { key: "bitrate", label: "Bitrate", kind: "step", def: 192, stops: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], unit: "kbps", major: [32, 64, 96, 128, 160, 192, 256, 320], when: (v) => v.mode === "ABR" || v.mode === "CBR",
        note: "ตั้งบิตเรตได้ 32–320 kbps ใช้กับโหมด ABR และ CBR",
        tip: tip("codecAdv.mp3.bitrate"),
        size: (v, x) => kbpsSize(num(v.bitrate, 192), x) },
      { key: "stereo", label: "Stereo mode", kind: "seg", def: "Joint stereo", opts: ["Joint stereo", "Stereo", "Mono"], note: "Joint stereo ประหยัดกว่าโดยเสียงไม่เสีย และเสียง 5.1 ch จะถูกรวมเป็น 2 ช่องก่อน",
        tip: tip("codecAdv.mp3.stereo"),
        size: "Mono เล็กลงในโหมด VBR" },
      { key: "quality", label: "Quality (-q)", kind: "step", def: 3, stops: ints(0, 9), note: "ความละเอียดในการคำนวณ 0 เสียงดีที่สุดแต่ช้าที่สุด 9 เร็วที่สุด ค่าตั้งต้นคือ 3",
        tip: tip("codecAdv.mp3.quality") },
      LOWPASS("LAME"),
    ],
  },
  ac3: {
    tip: tip("codecAdv.ac3"),
    cards: [
      { key: "bitrate", label: "Bitrate", kind: "step", def: 640, stops: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 448, 512, 576, 640], unit: "kbps", major: [32, 128, 192, 256, 384, 448, 640], note: "ตั้งบิตเรตได้ 32–640 kbps",
        tip: tip("codecAdv.ac3.bitrate"),
        size: (v, x) => kbpsSize(num(v.bitrate, 640), x) },
      { key: "dialnorm", label: "Dialnorm", kind: "step", def: -31, stops: ints(-31, -1), unit: "dB", major: [-31, -27, -23, -19, -15, -11, -7, -3], note: "บอกเครื่องเล่นว่าเสียงพูดดังแค่ไหน เพื่อให้เครื่องเล่นปรับความดัง ค่าตั้งต้นคือ −31",
        tip: tip("codecAdv.ac3.dialnorm") },
      { key: "cmix", label: "Center mix level", kind: "seg", def: "−4.5 dB", opts: ["−3 dB", "−4.5 dB", "−6 dB"], note: "ระดับช่องกลาง ตอนเครื่องเล่นลดเป็น 2.0 ch เอง",
        tip: tip("codecAdv.ac3.cmix") },
      { key: "smix", label: "Surround mix level", kind: "seg", def: "−6 dB", opts: ["−3 dB", "−6 dB", "Off"], note: "ระดับช่องรอบ ตอนเครื่องเล่นลดเป็น 2.0 ch เอง",
        tip: tip("codecAdv.ac3.smix") },
      { key: "room", label: "Room type", kind: "seg", def: "Not indicated", opts: ["Not indicated", "Large", "Small"], note: "ประเภทห้องที่มิกซ์ ข้อมูลประกอบ ไม่เปลี่ยนเสียง",
        tip: tip("codecAdv.ac3.room") },
      { key: "channels", label: "Channels", kind: "dd", def: "src", note: "จำนวนช่อง AC-3 เก็บได้สูงสุด 5.1 ch",
        tip: tip("codecAdv.ac3.channels"),
        size: "ตามบิตเรตที่ตั้ง ไม่ใช่จำนวนช่อง" },
    ],
  },
  flac: {
    tip: tip("codecAdv.flac"),
    cards: [
      { key: "level", label: "Compression level", kind: "step", def: 5, stops: ints(0, 8), note: "ระดับการบีบ 0 เร็วที่สุด 8 ไฟล์เล็กที่สุด และเสียงเหมือนต้นฉบับทุกระดับ",
        tip: tip("codecAdv.flac.level"),
        size: (v, x) => raw(x) * FLAC_P[num(v.level, 5)] / 100 },
      { key: "threads", label: "Threads", kind: "step", def: 4, stops: ints(1, 16), major: [1, 2, 4, 6, 8, 10, 12, 14, 16], eng: ["native"], note: "ใหม่ใน 1.5.0 แปลงหลายเส้นพร้อมกัน เร็วขึ้นมาก",
        tip: tip("codecAdv.flac.threads") },
      VERIFY("On"),
      BITS,
      RATE,
      { key: "block", label: "Block size", kind: "dd", def: "Auto", opts: [["Auto", "Auto (4,096)"], ["1152", "1,152"], ["2304", "2,304"], ["4096", "4,096"], ["4608", "4,608"]], note: "ผู้ทำแนะนำให้ปล่อย Auto",
        tip: tip("codecAdv.flac.block"),
        size: "แทบไม่เปลี่ยน" },
    ],
  },
  alac: {
    tip: tip("codecAdv.alac"),
    cards: [
      { key: "speed", label: "Speed", kind: "seg", def: "Normal", opts: ["Normal", "Fast"], note: "Fast แปลงเร็วขึ้นแต่ไฟล์ใหญ่ขึ้นชัดเจน ส่วนเสียงเหมือนต้นฉบับทั้งสองแบบ",
        tip: tip("codecAdv.alac.speed"),
        size: alacSize },
      BITS,
      RATE,
    ],
  },
  wv: {
    tip: tip("codecAdv.wv"),
    cards: [
      { key: "mode", label: "Mode", kind: "seg", def: "Normal", opts: ["Fast", "Normal", "High", "Very High"], note: "High เล็กลงแต่ถอดช้าลงเล็กน้อย",
        tip: tip("codecAdv.wv.mode"),
        size: wvSize },
      { key: "extra", label: "Extra", kind: "step", def: 0, stops: ints(0, 6), eng: ["native"], note: "บีบเพิ่มได้ 0–6 ใช้เวลาแปลงมากขึ้น แต่ตอนเล่นถอดเร็วเท่าเดิม",
        tip: tip("codecAdv.wv.extra"),
        size: wvSize },
      VERIFY("Off"),
      BITS,
      RATE,
    ],
  },
  ape: {
    tip: tip("codecAdv.ape"),
    cards: [
      { key: "level", label: "Compression level", kind: "seg", def: "Normal", opts: ["Fast", "Normal", "High", "Extra High", "Insane"], note: "ระดับการบีบ เสียงเหมือนต้นฉบับทุกระดับ ไม่มีช่อง Verify เพราะตัวบีบทำงานผ่าน DLL และไม่ถอดกลับมาเทียบ โปรแกรมจึงตรวจชนิดและความยาวของไฟล์ใหม่ให้แทน",
        tip: tip("codecAdv.ape.level"),
        size: apeSize },
      BITS,
      RATE,
    ],
  },
  tak: {
    tip: tip("codecAdv.tak"),
    cards: [
      { key: "preset", label: "Preset", kind: "step", def: 2, stops: ints(0, 4), pre: "-p", note: "0 เร็วที่สุด 4 ไฟล์เล็กที่สุด และเสียงเหมือนต้นฉบับทุกระดับ",
        tip: tip("codecAdv.tak.preset"),
        size: takSize },
      { key: "eval", label: "Evaluation", kind: "seg", def: "Normal", opts: ["Normal", "Extra", "Max"], note: "ให้ตัวแปลงลองหลายแบบเพิ่มเพื่อหาแบบที่เล็กที่สุด ตอนเล่นถอดเร็วเท่าเดิม",
        tip: tip("codecAdv.tak.eval"),
        size: takSize },
      BITS,
      RATE,
    ],
  },
};

/** การ์ดที่ตัวแปลงนี้มี และค่าตอนนี้ทำให้แสดง */
export function cardsFor(c: Codec["id"], eng: string, v: Vals): Card[] {
  const e = engOf(eng), ev = engVals(c, eng, v);
  return ADV[c].cards.filter((k) => (!k.eng || k.eng.includes(e)) && (!k.when || k.when(ev)));
}

const engOf = (eng: string) => (eng === "native" || eng === "qaac" || eng === "fdkaac" ? eng : "ffmpeg");
/** fdkaac ไม่มีโหมด TVBR CVBR ABR · ชุดค่าที่ตั้งเป็นระดับคุณภาพใช้ VBR ชุดที่ตั้งเป็นบิตเรตใช้ CBR บิตเรตเดียวกัน */
const FDK_MODE: Record<string, string> = { TVBR: "VBR", CVBR: "CBR", ABR: "CBR" };

/** ค่าของการ์ดตามที่ตัวแปลงนี้ใช้จริง ใช้ทั้งตอนเลือกการ์ดที่แสดงและตอนส่งค่าฝั่ง Rust (AUDIT ข้อ 16)
    โหมดที่ไม่อยู่ในตัวเลือกของการ์ดตัวแปลงนี้กลับเป็นค่าตั้งต้นของการ์ดนั้น · ช่องที่ตัวแปลงนี้ไม่มีการ์ดเลย (โหมดของ AAC ตอนใช้ ffmpeg) ไม่ใส่
    เดิมเลือกการ์ดจากค่าดิบ โหมด TVBR ของชุดค่าแบบง่ายซ่อนการ์ดบิตเรตของ ffmpeg ได้ 256 kbps ทุกชุด */
export function engVals(c: Codec["id"], eng: string, v: Vals): Vals {
  const e = engOf(eng), mine = ADV[c].cards.filter((k) => !k.eng || k.eng.includes(e));
  const out: Vals = { ...v };
  for (const k of ADV[c].cards) if (!mine.some((m) => m.key === k.key)) delete out[k.key];
  for (const k of mine) {
    // ปรับเฉพาะโหมด การ์ดอื่นบางใบ (จำนวนช่อง ความถี่) ใช้ตัวเลือกที่คิดตอนวาดจากต้นฉบับ ไม่ตรงกับ opts ในตาราง
    if (!k.opts || k.key !== "mode") continue;
    const cur = k.key in out ? out[k.key] : k.def;
    const raw = c === "aac" && e === "fdkaac" && k.key === "mode" ? FDK_MODE[String(cur)] ?? cur : cur;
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

/* ---------- ตัวย่อกับชื่อเต็ม · พี่กันสั่ง "ตัวย่อทุกตัวในนี้ วงเล็บคำเต็มด้วย" "ชื่อ codec ทั้งหมดใส่ชื่อเต็มด้วย" (มอคอัป ABBR) ---------- */
export const ABBR: Record<string, string> = {
  "HE-AAC v2": "High-Efficiency Advanced Audio Coding version 2", "HE-AAC": "High-Efficiency Advanced Audio Coding", "AAC-LC": "Advanced Audio Coding Low Complexity",
  TVBR: "True Variable Bitrate", CVBR: "Constrained Variable Bitrate", VBR: "Variable Bitrate", ABR: "Average Bitrate", CBR: "Constant Bitrate",
  SBR: "Spectral Band Replication", PS: "Parametric Stereo", "EBU R128": "European Broadcasting Union Recommendation R 128",
  LUFS: "Loudness Units relative to Full Scale",  WAV: "Waveform Audio File Format", MKV: "Matroska Video", MP4: "MPEG-4 Part 14", PCM: "Pulse-Code Modulation", DTS: "Digital Theater Systems", PAL: "Phase Alternating Line",
  LAME: "LAME Ain't an MP3 Encoder", IETF: "Internet Engineering Task Force", HDMI: "High-Definition Multimedia Interface",
  ffmpeg: "Fast Forward MPEG", qaac: "QuickTime AAC encoder", fdkaac: "Fraunhofer FDK AAC",
  Opus: "Opus Interactive Audio Codec", AAC: "Advanced Audio Coding", MP3: "MPEG-1 Audio Layer III", "AC-3": "Dolby Digital", "E-AC-3": "Dolby Digital Plus",
  FLAC: "Free Lossless Audio Codec", WavPack: "WavPack Hybrid Lossless", APE: "Monkey's Audio", TAK: "Tom's lossless Audio Kompressor", TrueHD: "Dolby TrueHD", Dialnorm: "Dialogue Normalization",
};
const reEsc = (k: string) => k.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
// หน่วย kbps kHz Hz dB ms ไม่วงเล็บคำเต็ม (พี่กันสั่ง 11 พ.ย. 2569 "ไม่วงเล็บตัวนี้" ถึง kbps กับ kHz · "ไม่ต้องวงเล้บคำว่า เดซิเบล")
export const ABBR_RE =new RegExp("(?<![A-Za-z0-9-])(" + Object.keys(ABBR).sort((a, b) => b.length - a.length).map(reEsc).join("|") + ")(?![A-Za-z0-9-])", "g");
