/* ผลตรวจจากกราฟความถี่เฉลี่ย (แยกจาก usePsdData.ts BUGS ข้อ 1194) */
import { useMemo } from "react";
import type { Q1 } from "./usePsdSeries";
import type { Tip } from "../../../lib/codecAdv";
import { fillTip, tip } from "../../../lib/tips";
import { LOSSLESS_CODECS, MOVIE_LOSSLESS } from "../spek/spekEdge";
import { minus } from "../common";

/** ผลตรวจจากกราฟ เสียงฮัม ไฟล์ปลอม อัปแซมเปิล */
export function usePsdChecks(pg: Q1) {
  const { psd, dTop, hum, topF, nyq, codec, series } = pg;
  /** ตรวจเพิ่มจากข้อมูลที่กราฟคิดแล้ว ไม่โหลดอะไรใหม่ · ทุกข้อบอกว่าน่าสงสัย */
  const checks = useMemo(() => {
    const out: { k: string; warn: boolean; b: string; d?: string; title: string; tip: Tip }[] = [];
    if (!psd) return out;
    const rate = psd.rate,
      binHz = psd.rate / psd.size,
      d = dTop,
      at = (fr: number) => d[Math.max(0, Math.min(d.length - 1, Math.round(fr / binHz)))];
    const avg = (f0: number, f1: number) => {
      const i0 = Math.max(0, Math.floor(f0 / binHz)),
        i1 = Math.min(d.length - 1, Math.ceil(f1 / binHz));
      let sum = 0,
        n = 0;
      for (let i = i0; i <= i1; i++) {
        sum += d[i];
        n++;
      }
      return n ? sum / n : -150;
    };
    if (hum.length)
      out.push({
        k: "hum",
        warn: true,
        b: `เสียงหึ่งจากไฟบ้าน (hum) ยอดแคบที่ ${[...new Set(hum.map((x) => x[2]))].sort((a, b) => a - b).join(" ")} Hz`,
        d: "มักมาจากสายไมค์หรือปลั๊กพ่วง แต่ในหนังอาจเป็นเสียงประกอบที่ตั้งใจใส่",
        title: "เสียงหึ่งจากไฟบ้าน",
        tip: tip("usePsdData.hum"),
      });
    // ขอบบนของเสียง เสียงสูงหายดิ่งเป็นเส้นตรง
    const top = topF,
      below = avg(top - 1500, top - 300),
      above = top + 1500 < nyq ? avg(top + 300, top + 1500) : -150,
      cliff = top > 1000 && top < nyq * 0.92 && below - above > 25;
    // ตรวจหน้าผาก่อน แล้วค่อยตรวจอัปแซมเปิล แบบ SpekView (AUDIT 2026-12-12 ข้อ 59 · เดิมตรวจอัปแซมเปิลก่อน ไฟล์ 88.2 kHz ขึ้นไปที่ทำจาก MP3 ไม่ขึ้นเตือนไฟล์ไม่ลดคุณภาพปลอมเลย)
    // เตือนไฟล์ไม่ลดคุณภาพปลอมเฉพาะชนิดไม่ลดคุณภาพ · MP3 AAC AC-3 ขอบบนตัดเป็นหน้าผาเป็นเรื่องปกติของชนิดนั้น
    // เดิมไม่รู้ชนิดเสียง เตือนไฟล์ MP3 AAC AC-3 ทุกไฟล์ และขัดกับหน้าความถี่ (AUDIT 12 พ.ย. 2569 ข้อ 21)
    const lossy = cliff && top >= 15000 && top <= 20600 && LOSSLESS_CODECS.includes(codec);
    // เสียงหนังแบบไม่ลดคุณภาพที่ปลอม มักทำจาก AC-3 หรือ DTS ของแผ่น
    const fromWord = MOVIE_LOSSLESS.includes(codec) ? "AC-3 DTS MP3 หรือ AAC" : "MP3 หรือ AAC";
    if (lossy)
      out.push({
        k: "lossy",
        warn: true,
        b: `อาจเคยเป็น ${fromWord} มาก่อน เสียงสูงถูกตัดเป็นเส้นตรงที่ราว ${(top / 1000).toFixed(1)} kHz`,
        d: "ไฟล์ไม่ลดคุณภาพที่ทำจากต้นฉบับจริงไม่ควรถูกตัดดิ่งที่ 16 19 หรือ 20 kHz",
        title: "ไฟล์ไม่ลดคุณภาพปลอม",
        tip: tip("usePsdData.lossy"),
      });
    // อัปแซมเปิล ดูว่าเหนือ 25 kHz เงียบสนิทไหม ไม่ดูความดิ่ง เพราะตัวแปลงอัตราสุ่มทำให้เสียงค่อย ๆ จางจาก 20 ถึง 24 kHz (ลองกับไฟล์ที่แปลง 44.1 เป็น 96 kHz ด้วย ffmpeg เหนือ 24 kHz อยู่ที่ −140 dB)
    const hiBand = rate >= 88200 ? avg(25000, Math.min(40000, nyq * 0.9)) : 0,
      upsampled = !lossy && rate >= 88200 && hiBand < -125 && avg(8000, 16000) > -105;
    if (upsampled)
      out.push({
        k: "upsample",
        warn: true,
        b: `อาจเป็นไฟล์อัปแซมเปิล ไฟล์ ${(rate / 1000).toFixed(1)} kHz แต่ไม่มีเสียงเหนือ ${(top / 1000).toFixed(1)} kHz`,
        d: "น่าจะแปลงมาจากไฟล์ 44.1 หรือ 48 kHz ไม่ได้ละเอียดจริงตามตัวเลข",
        title: "อัปแซมเปิล",
        tip: tip("usePsdData.upsample"),
      });
    // เกือบโมโน ดูได้เมื่อมีเส้น S (โหมดซ้อนทุกช่องของไฟล์สองช่อง)
    const iM = series.findIndex((sr) => sr.key === "M"),
      iS = series.findIndex((sr) => sr.key === "S");
    if (iM >= 0 && iS >= 0) {
      const m = series[iM].d,
        sd = series[iS].d;
      let dm = 0,
        n = 0;
      for (let i = Math.round(100 / binHz); i < Math.min(m.length, Math.round(10000 / binHz)); i++) {
        dm += sd[i] - m[i];
        n++;
      }
      const gap = n ? dm / n : 0;
      if (gap < -30)
        out.push({
          k: "mono",
          warn: true,
          b: `เกือบเป็นโมโน เสียงข้าง (S) เบากว่าเสียงกลาง (M) ราว ${Math.round(-gap)} dB`,
          d: "ซ้ายกับขวาแทบเหมือนกัน อาจเป็นเสียงโมโนที่ทำเป็นสองช่อง",
          title: "เกือบเป็นโมโน",
          tip: tip("usePsdData.mono"),
        });
    }
    // DC offset พลังงานกองที่ 0 Hz
    const dc = d[0],
      low = avg(20, 200);
    if (dc > -60 && dc - low > 15)
      out.push({
        k: "dc",
        warn: true,
        b: `อาจมี DC offset พลังงานกองที่ 0 Hz (${minus(dc.toFixed(0))} dB)`,
        d: "คลื่นเสียงทั้งเส้นเยื้องจากศูนย์ อาจทำให้มีเสียงป๊อกตอนเริ่มหรือตัดต่อ",
        title: "DC offset",
        tip: tip("usePsdData.dc"),
      });
    // ไม่พบอะไร เหลือบรรทัดสั้นบรรทัดเดียว รายละเอียดอยู่ใน ⓘ (พี่กันทัก "กินที่จัง ที่บอกไม่มีอะไร่นาสงสัย")
    if (!out.length)
      out.push({
        k: "ok",
        warn: false,
        b: "ไม่พบอะไรน่าสงสัย",
        title: "สิ่งที่ตรวจ",
        tip: fillTip(tip("usePsdData.ok"), { mono: iS >= 0 ? "" : tip("usePsdData.okMono").w + " " }),
      });
    void at;
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [psd, hum, series]);
  return { checks };
}
export type Q2 = Q1 & ReturnType<typeof usePsdChecks>;
