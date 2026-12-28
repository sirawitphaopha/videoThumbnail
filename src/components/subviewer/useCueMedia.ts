/* ภาพหนัง คลื่นเสียง ภาพความถี่ของบรรทัดที่เลือกในตัวดูซับ (แบบ Aegisub) ดึง จำไว้ และวาดคลื่นลงผืนภาพ (แบ่งไฟล์ BUGS ข้อ 1294)
   ที่จำไว้ขึ้นทันที เปิดตัวดูซับซ้ำไม่ต้องดึงใหม่ (BUGS ข้อ 359.3 359.6) */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { graphApi, subApi, type GWindow, type SubText } from "../../lib/api";
import { LUT, dec, keepLru } from "./svShared";
import { useOnChange } from "../../lib/useOnChange";

/* ที่จำนอกตัวดู (BUGS ข้อ 359.3 359.6 รายงานข้อ 346.3 ข้อ 3 กับ 6)
   viewKeep บรรทัดที่เลือก คำค้น แบบคลื่น ต่อไฟล์และแทร็ก · เปิดตัวดูซ้ำหรือสลับแทร็กไปกลับแล้วอยู่ที่เดิม
   frameKeep waveKeep specKeep ภาพหนัง คลื่น ภาพความถี่ ต่อบรรทัด · กลับไปบรรทัดที่เคยดูขึ้นทันที ไม่ถอดใหม่
   ภาพหนังราว 30 KB ต่อภาพ คลื่น 600 ค่า ภาพความถี่ราว 100 ถึง 300 KB จึงจำความถี่น้อยกว่า */
type ViewKeep = { sel: number; q: string; look: "wave" | "spec" };
/** บรรทัดที่เลือก คำค้น แบบคลื่น ของซับแต่ละแทร็ก */
export const viewKeep = keepLru<ViewKeep>(40);
const frameKeep = keepLru<string>(120);
const waveKeep = keepLru<number[]>(200);
const specKeep = keepLru<GWindow>(30);
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, {
    __tvKeep: () => ({ views: viewKeep.size, frames: frameKeep.size, waves: waveKeep.size, specs: specKeep.size }),
  });

type CueMediaIn = {
  movie: string;
  refStream: number | null;
  refIdx: number | null;
  tab: "aeg" | "long" | "pad";
  cues: SubText["cues"];
  sel: number;
  /** ดีเลย์ของแทร็กเป็นวินาที */
  d: number;
  look: "wave" | "spec";
};
export function useCueMedia(p: CueMediaIn) {
  const { tab, cues, sel, d, look } = p;
  const [frame, setFrame] = useState<string | null>(null);
  const [wave, setWave] = useState<{ t0: number; t1: number; v: number[] } | null>(null);
  const [spec, setSpec] = useState<{ t0: number; t1: number; w: GWindow } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const c = cues[sel];
  // ภาพหนัง คลื่น ภาพความถี่ ของบรรทัดที่เลือก (แบบ Aegisub) แยกเป็นสามส่วน (BUGS ข้อ 359.6)
  // เดิมรวมในตัวเดียวที่ผูกกับแบบคลื่น สลับรูปคลื่นกับความถี่แล้วถอดภาพหนังกับคลื่นใหม่ด้วย ทั้งที่สองอย่างนี้ไม่ขึ้นกับแบบ
  // ที่จำไว้ขึ้นทันที · ที่ยังไม่มีรอนิดหนึ่ง กดเลื่อนเร็ว ๆ ไม่ถอดทุกแถว
  const ft = c ? c.start + d + Math.min(0.3, (c.end - c.start) / 2) : 0;
  const w0 = c ? Math.max(0, c.start + d - 3) : 0,
    w1 = c ? c.end + d + 3 : 0;
  const on = tab === "aeg" && !!c,
    span = `${w0.toFixed(3)}|${w1.toFixed(3)}`,
    frameKey = on && p.movie ? `${p.movie}|${ft.toFixed(3)}` : "",
    waveKey = on && p.movie && p.refStream != null ? `${p.movie}|${p.refStream}|${span}` : "",
    specKey = waveKey && look === "spec" && p.refIdx != null ? `${p.movie}|${p.refIdx}|${span}` : "";
  // ที่จำไว้ขึ้นก่อนวาด ตอนเปิดไม่ขึ้นโครงจาง ตอนเลื่อนไม่เห็นของบรรทัดก่อนแวบ
  useOnChange([on, p.movie, frameKey], () => {
    const got = frameKeep.get(frameKey);
    // เปิดไฟล์ซับอย่างเดียวจากหน้าซับไตเติล ไม่มีหนังให้ดึงภาพกับคลื่น (BUGS ข้อ 104)
    if (on && !p.movie) setFrame("");
    else if (got) setFrame(got);
  });
  useOnChange([waveKey], () => {
    const v = waveKeep.get(waveKey);
    if (v) setWave({ t0: w0, t1: w1, v });
  });
  useOnChange([specKey], () => {
    const w = specKeep.get(specKey);
    if (w) setSpec({ t0: w0, t1: w1, w });
  });
  useEffect(() => {
    if (!frameKey || frameKeep.get(frameKey)) return;
    let live = true;
    const tm = setTimeout(() => {
      subApi.frame(p.movie, ft, 360).then(
        (f) => {
          frameKeep.set(frameKey, f);
          if (live) setFrame(f);
        },
        () => {
          if (live) setFrame("");
        },
      );
    }, 120);
    return () => {
      live = false;
      clearTimeout(tm);
    };
  }, [frameKey, ft, p.movie]);
  useEffect(() => {
    if (!waveKey || waveKeep.get(waveKey)) return;
    let live = true;
    const tm = setTimeout(() => {
      subApi.wave(p.movie, p.refStream!, w0, w1, 600).then(
        (v) => {
          waveKeep.set(waveKey, v);
          if (live) setWave({ t0: w0, t1: w1, v });
        },
        () => {},
      );
    }, 120);
    return () => {
      live = false;
      clearTimeout(tm);
    };
  }, [waveKey, w0, w1, p.movie, p.refStream]);
  // ภาพความถี่ใช้คำสั่งเดียวกับหน้ากราฟเสียง ขอเฉพาะตอนเลือกแบบความถี่
  useEffect(() => {
    if (!specKey || specKeep.get(specKey)) return;
    let live = true;
    const tm = setTimeout(() => {
      graphApi.window(p.movie, p.refIdx!, w0, w1, 600, 128, true).then(
        (w) => {
          if (!w) return;
          specKeep.set(specKey, w);
          if (live) setSpec({ t0: w0, t1: w1, w });
        },
        () => {},
      );
    }, 120);
    return () => {
      live = false;
      clearTimeout(tm);
    };
  }, [specKey, w0, w1, p.movie, p.refIdx]);

  useLayoutEffect(() => {
    const el = cv.current;
    if (!el || !wave || !c) return;
    const r = window.devicePixelRatio || 1,
      w = el.clientWidth,
      h = el.clientHeight;
    el.width = Math.round(w * r);
    el.height = Math.round(h * r);
    const g = el.getContext("2d")!;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    const X = (t: number) => ((t - wave.t0) / (wave.t1 - wave.t0)) * w;
    // ความถี่ · ช่องที่ดังสุดของทุกช่องเสียง แกนตั้งความถี่แบบล็อก ต่ำล่าง สูงบน
    const sp = look === "spec" && spec && spec.t0 === wave.t0 ? spec.w : null;
    if (sp && sp.spec.length) {
      const chs = sp.spec.map(dec),
        cols = sp.cols,
        bins = sp.bins;
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = bins;
      const og = off.getContext("2d")!,
        img = og.createImageData(cols, bins);
      for (let r = 0; r < bins; r++)
        for (let col = 0; col < cols; col++) {
          let v = 0;
          for (const a of chs) v = Math.max(v, a[col * bins + (bins - 1 - r)] ?? 0);
          const o = (r * cols + col) * 4;
          img.data[o] = LUT[v * 3];
          img.data[o + 1] = LUT[v * 3 + 1];
          img.data[o + 2] = LUT[v * 3 + 2];
          img.data[o + 3] = 255;
        }
      og.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(off, 0, 0, w, h);
    }
    cues.forEach((x, i) => {
      const a = x.start + d,
        b = x.end + d;
      if (b < wave.t0 || a > wave.t1) return;
      const on = i === sel;
      g.fillStyle = on ? "rgba(233,138,172,.32)" : "rgba(233,138,172,.14)";
      g.fillRect(X(a), 0, X(b) - X(a), h);
      g.fillStyle = sp ? "#ffffff" : on ? "#7a2346" : "#b28a9a";
      g.font = `${on ? 700 : 600} 11px Sarabun`;
      g.fillText(String(x.n), X(a) + 4, 13);
    });
    if (!sp) {
      const mid = h / 2;
      g.fillStyle = "rgba(74,43,56,.08)";
      g.fillRect(0, mid, w, 1);
      g.fillStyle = "#d9719a";
      for (let x = 0; x < w; x++) {
        const v = wave.v[Math.floor((x / w) * wave.v.length)] ?? 0;
        const y = v * (mid - 4);
        g.fillRect(x, mid - y, 1, Math.max(1, y * 2));
      }
    }
    g.fillStyle = sp ? "#ffffff" : "#c2547f";
    g.fillRect(X(c.start + d) - 1, 0, 2, h);
    g.fillRect(X(c.end + d) - 1, 0, 2, h);
  }, [wave, spec, look, sel, c, cues, d]);

  return { c, cv, frame, wave };
}
