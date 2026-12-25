/* ขอบบนของเสียง กับผลตรวจว่าไฟล์แปลงมาจากแบบเสียคุณภาพไหม (แยกจาก SpekView.tsx BUGS ข้อ 1194) */

/* ---------- วิเคราะห์ (แบบ Spek) ---------- */
export const SPK = { L: 62, R: 92, T: 58, B: 36 };

/** ขอบบนของเสียง · top = ความถี่สูงสุดที่ดังกว่า −90 dB อย่างน้อย 5% ของเวลา
    cliff = ใต้ขอบ 1 kHz ดังกว่าเหนือขอบกี่ dB · ตัวเข้ารหัส MP3 AAC ตัดเป็นหน้าผา ต่างกันหลายสิบ dB · เสียงที่ค่อย ๆ เบาลงเองต่างกันน้อย
    ดีกว่ามอคอัปที่ดูแค่ top · เพลงที่ไม่มีเสียงสูงจริง ๆ ไม่โดนหาว่าแปลงมา (พี่กัน "ถ้าระบบเราทำได้ดีกว่า เอาตามระบบเรานะ") */
/** ระดับที่นับว่ามีเสียง ค่า 0–255 ของภาพความถี่ (ช่วง −120 ถึง 0 dB) · 85 ราว −80 dB
    เดิม 64 (−90 dB) ชนเสียงรบกวนพื้นของไฟล์ 16 บิตพอดี FLAC ที่แปลงจาก MP3 AAC 128k เหนือจุดตัดเหลือแต่เสียงรบกวน −90 ถึง −91 dB ถูกนับว่ามีเสียงถึง 22 kHz
    ลองกับ FLAC จริงของพี่กัน 19 อัลบั้มกับไฟล์ปลอม 16 ไฟล์ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.2) */
export const PRESENT = 85;
export function edgeOf(srcs: Uint8Array[], B: number, c0: number, c1: number, nyq: number) {
  const n = Math.max(1, c1 - c0),
    pres = new Float32Array(B),
    mean = new Float32Array(B);
  for (let b = 0; b < B; b++) {
    let p = 0,
      s = 0;
    for (let c = c0; c < c1; c++) {
      let m = 0;
      for (const d of srcs) m = Math.max(m, d[c * B + b] ?? 0);
      if (m > PRESENT) p++;
      s += m;
    }
    pres[b] = p / n;
    mean[b] = ((s / n) * 120) / 255;
  }
  let tb = 0;
  for (let b = B - 1; b > 0; b--)
    if (pres[b] > 0.05) {
      tb = b;
      break;
    }
  const w = Math.max(2, Math.round(1000 / (nyq / B)));
  const avg = (a: number, z: number) => {
    let s = 0,
      k = 0;
    for (let b = Math.max(0, a); b <= Math.min(B - 1, z); b++) {
      s += mean[b];
      k++;
    }
    return k ? s / k : 0;
  };
  // หน้าผาของความดังเฉลี่ย ใช้เมื่อเหนือหน้าผาเฉลี่ยเบากว่า −80 dB · MP3 AAC บิตเรตต่ำปล่อยเสียงสูงแวบ ๆ บางช่วง ตัวนับเวลาที่มีเสียงหลงว่ามีเสียงถึงขอบบน
  // FLAC ที่แปลงจาก MP3 128k ของพี่กันเฉลี่ยตัดจาก −57 เหลือ −85 dB ที่ 17 kHz แต่ยอดแวบ −55 dB ทำให้ขึ้นว่าเสียงถึง 22 kHz (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.2)
  const tb0 = tb;
  for (let b = Math.round(10000 / (nyq / B)), best = 25; b < tb0 - 2; b++) {
    const cl = avg(b - w, b) - avg(b + 2, b + 2 + w);
    if (cl > best && avg(b + 2, tb0) < 40) {
      best = cl;
      tb = b;
    }
  }
  return {
    top: ((tb + 1) / B) * nyq,
    cliff: tb >= B - 3 ? 0 : avg(tb - w, tb) - avg(tb + 2, tb + 2 + w),
    full: tb >= B - 3 - w,
  };
}

/** ตีความขอบบน · เกณฑ์ตามมอคอัปที่พี่กันผ่าน FLAC ต่ำกว่า 19.5 kHz · AC-3 กับ E-AC-3 ต่ำกว่า 19 kHz · AAC ต่ำกว่า 15.5 kHz · เพิ่มเงื่อนไขว่าต้องตัดเป็นหน้าผา
    ไฟล์ไม่บีบอัดทุกชนิดใช้เกณฑ์ 19.5 kHz แบบ FLAC · เดิมรู้จักแค่บางชื่อ WavPack TrueHD DTS-HD MA ที่แปลงจาก MP3 ขึ้นว่าไม่มีร่องรอย APE TAK TTA ไม่ถูกตรวจ (AUDIT 12 พ.ย. 2569 ข้อ 2)
    ชื่อชนิดเสียงมาจาก probe.rs audio_name ชนิดที่ไม่มีชื่อเฉพาะเป็นชื่อ ffmpeg ตัวพิมพ์ใหญ่ เช่น WAVPACK APE TAK TTA MLP */
/** ชนิดเสียงที่ไม่ลดคุณภาพ ใช้ทั้งหน้าความถี่และหน้าความถี่เฉลี่ย (AUDIT 12 พ.ย. 2569 ข้อ 21 ใช้รายชื่อเดียวกัน) */
export const LOSSLESS_CODECS = ["FLAC", "PCM", "ALAC", "TrueHD", "MLP", "DTS-HD MA", "WAVPACK", "APE", "TAK", "TTA"];
/** เสียงหนังแบบไม่ลดคุณภาพ ที่ปลอมมักทำจาก AC-3 หรือ DTS ของแผ่น ไม่ใช่แค่ MP3 AAC (AUDIT 2026-12-12 ข้อ 59) */
export const MOVIE_LOSSLESS = ["TrueHD", "MLP", "DTS-HD MA", "PCM"];
/** ผลตรวจ s คำสั้นบนแถบล่าง · id กับ vals ประโยคเต็มในปุ่ม ⓘ จากทะเบียนหมายเหตุ ส่วนที่เปลี่ยนตามไฟล์เป็นป้ายตัวแปร
    (BUGS ข้อ 491.1 พี่กันสั่ง "เอาไปด้วย เเต่ก็ให้มันแก้ได้เฉพาะคำหลัก ส่วนอักษรที่จะเปลี่ยนตลอดก็เว้ยไว้ หรือใส่เครื่องหมายไว้น่ะ") */
export function spekVerdict(
  codec: string,
  rate: number,
  e: { top: number; cliff: number; full: boolean },
): { warn: boolean; s: string; id: string; vals: Record<string, string> } {
  const LOSSLESS = LOSSLESS_CODECS;
  const SHOW: Record<string, string> = { WAVPACK: "WavPack", APE: "Monkey's Audio" };
  const LOSSY_LIMIT: Record<string, number> = { "AC-3": 19000, "E-AC-3": 19000, AAC: 15500 };
  const lossless = LOSSLESS.includes(codec),
    nm = SHOW[codec] ?? codec;
  const limit = lossless ? 19500 : LOSSY_LIMIT[codec];
  const NORM: Record<string, string> = {
    FLAC: "FLAC ของจริงมีเสียงถึงราว 20–22 kHz",
    PCM: "ไฟล์ WAV ของจริงมีเสียงถึงราว 20 kHz ขึ้นไป",
    ALAC: "ALAC ของจริงมีเสียงถึงราว 20–22 kHz",
    "AC-3": "ปกติของ AC-3 มีเสียงถึงราว 19 kHz ขึ้นไป",
    "E-AC-3": "ปกติของ E-AC-3 มีเสียงถึงราว 19 kHz ขึ้นไป",
    AAC: "ปกติของ AAC ตัดเสียงสูงตามบิตเรต โดยบิตเรตต่ำตัดราว 16 kHz และบิตเรตสูงได้เกือบเต็มช่วง",
    MP3: "ปกติตัวเข้ารหัส MP3 ตัดเสียงสูงทิ้งเองตามบิตเรต โดยที่ 128 kb/s ตัดราว 17 kHz และที่ 320 kb/s ตัดราว 20 kHz",
    Opus: "ปกติของ Opus ตัดเสียงสูงที่ราว 20 kHz",
  };
  const norm = NORM[codec] ?? (lossless ? `${nm} ของจริงมีเสียงถึงราว 20 kHz ขึ้นไป` : undefined);
  // ป้าย {norm} ต่อหลังคำเชื่อมไทย ขึ้นต้นด้วยคำอังกฤษเว้นวรรคหนึ่งช่อง (พี่กันทัก 13 พ.ย. 2569 "ที่ ซึ่ง อัน ก็เสริมไป ไม่เอาคำภาษษอังกิดเขียนต่อกันถ้ามันคือวรรค")
  const join = (t: string) => (/^[A-Za-z]/.test(t) ? " " : "") + t;
  const khz = (e.top / 1000).toFixed(1),
    sharp = e.cliff > 25;
  // s = คำสั้นบนแถบล่าง บอกผลตรง ๆ ไม่มีตัวเลข (พี่กันทัก 13 พ.ย. 2569 "บอกแบบนี้จะรู้เรื่องไหมว่าปกติหรือไม่ ก็บอกว่าปกติสิ" · "จะเขียนหยุดที่ 16.8 ทำไม เรารู้เรื่องไหน")
  const V = (k: string) => `SpekView.verdict.${k}`;
  if (e.top < 10000) return { warn: false, s: "ตรวจไม่ได้", id: V("low"), vals: { khz } };
  // เสียงหนังแบบไม่ลดคุณภาพที่ปลอมมักทำจาก AC-3 หรือ DTS ของแผ่น · เดิมบอกแค่ MP3 กับ AAC
  const movie = MOVIE_LOSSLESS.includes(codec);
  if (sharp && limit && e.top < limit)
    return {
      warn: true,
      s: !lossless ? "น่าจะแปลงมาจากไฟล์คุณภาพต่ำ" : movie ? "น่าจะแปลงมาจาก AC-3 หรือ DTS" : "น่าจะแปลงมาจาก MP3",
      id: V("cut"),
      vals: {
        codec: nm,
        khz,
        norm: join(norm ?? ""),
        guess: !lossless
          ? "แปลงต่อมาจากไฟล์ที่คุณภาพต่ำกว่า"
          : movie
            ? "แปลงมาจาก AC-3 DTS MP3 หรือ AAC"
            : "แปลงมาจาก MP3 หรือ AAC",
      },
    };
  // ไฟล์ 88.2 kHz ขึ้นไปที่เสียงหยุดต่ำกว่า 25 kHz ไม่ได้ใช้ช่วงความละเอียดสูงเลย ไม่ต้องรอหน้าผาชัด · FLAC ที่แปลงขึ้นจาก 44.1 kHz ของเพลงที่เสียงสูงค่อย ๆ เบาลงเองไม่มีหน้าผา เดิมหลุด
  // hi-res จริงของพี่กัน 9 อัลบั้มมีเสียงถึง 33 ถึง 48 kHz ทุกไฟล์ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.2)
  if (lossless && rate >= 88200 && e.top < 25000)
    return {
      warn: true,
      s: "ไม่ใช่ความละเอียดสูงจริง",
      id: V("hires"),
      vals: { rate: (rate / 1000).toLocaleString("en-US"), khz },
    };
  const s = "ปกติ";
  if (!lossless)
    return {
      warn: false,
      s,
      id: V("lossy"),
      vals: { khz, norm: join(norm ?? (e.full ? "มีเสียงเต็มช่วงถึงขอบบนของไฟล์" : "ดูจากขอบบนของความถี่ที่มีเสียง")) },
    };
  if (e.top > 24500) return { warn: false, s, id: V("over24"), vals: { khz } };
  if (e.top < 19500) return { warn: false, s, id: V("soft"), vals: { khz } };
  // ขอบตัดเป็นเส้นตรงแต่สูงพอ ตัวกรองตอนอัดหรือแปลงอัตราสุ่มก็ตัดแบบนี้ MP3 บิตเรตสูงก็ตัดราว 20 kHz จึงห้ามบอกว่าไม่มีร่องรอย
  if (sharp && !e.full) return { warn: false, s: "บอกแน่ไม่ได้", id: V("unsure"), vals: { khz } };
  return { warn: false, s, id: V("clean"), vals: { khz, norm: join(norm ?? "") } };
}

/* ใช้ทั้งหน้ากราฟกับหน้าเทียบไฟล์ (ย้ายจาก GraphPage.tsx ขั้น 1.9 อยู่ไฟล์นี้เพราะอ่านขอบจาก SPK) */
/** ขอบซ้ายของแถบสีกราฟความถี่ (เส้นกรอบกราฟ) · รายการที่กางจากหัวกราฟต้องไม่เลยเส้นนี้ ไม่บังแถบสีกับตัวเลข dB (BUGS ข้อ 77 ต่อ · พี่กันยืนยัน 13 พ.ย. 2569 "ใช่ บังแถบสี") · ไม่ได้อยู่หน้าความถี่คืน null */
export const spekEdge = () => {
  const cv = [...document.querySelectorAll<HTMLElement>(".spekbox canvas[data-spek]")].find((e) => e.offsetParent);
  return cv ? cv.getBoundingClientRect().right - SPK.R - 4 : null;
};
