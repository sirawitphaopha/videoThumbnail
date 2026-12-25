/* ภาพจากหนังของบรรทัดที่เลือก กับปุ่มคัดลอกและบันทึกภาพ (แยกจาก OcrTable.tsx BUGS ข้อ 1194) */
import { useEffect, useState } from "react";
import { useOnChange } from "../../lib/useOnChange";
import type { OcrRow } from "../../lib/ocrJob";
import { ocrApi, pickSave, subApi } from "../../lib/api";
import { IbSave, IcCopy } from "../../components/icons";

/** วงหมุนตอนกำลังดึงภาพหนัง ลอกจากวงโหลดภาพเต็มของหน้าแตกเฟรม (FrameViewer.tsx gvring) */
export function FrameRing() {
  return (
    <span className="ocr-frring" role="status" aria-label="กำลังดึงภาพหนัง" data-ocr-frring>
      <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
        <circle cx="27" cy="27" r="23" fill="rgba(0,0,0,.55)" stroke="rgba(255,255,255,.25)" strokeWidth="4" />
        <circle
          cx="27"
          cy="27"
          r="23"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeDasharray="36 108"
          className="ocr-frspin"
        />
      </svg>
    </span>
  );
}
/* ภาพจากหนังของบรรทัดที่เลือก จำไว้นอกหน้า ตามหนัง ภาพ เวลา (BUGS ข้อ 346.1 ⑩) · เดิมจำในหน้า สลับกลับมาหรือเลือกบรรทัดเดิมซ้ำ ffmpeg ถอดใหม่
   จำล่าสุด 120 ภาพ (ภาพสูง 360 ราวภาพละ 30 ถึง 60 KB) */
const frameKeep = new Map<string, string>();
export function useFrame(movie: string, r: OcrRow | undefined, on: boolean) {
  const k = on && movie && r ? `${movie}|${r.item.n}|${r.item.start}` : "";
  const start = r?.item.start ?? 0,
    end = r?.item.end;
  // ภาพอ่านจากที่จำไว้ตรง ๆ ภาพใหม่มาถึงแล้วสั่งวาดอีกรอบ
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!k || frameKeep.has(k)) return;
    let live = true;
    const mid = end != null ? (start + end) / 2 : start + 0.5;
    subApi.frame(movie, mid, 360).then(
      (u) => {
        frameKeep.delete(k);
        frameKeep.set(k, u);
        while (frameKeep.size > 120) {
          const o = frameKeep.keys().next().value;
          if (o === undefined) break;
          frameKeep.delete(o);
        }
        if (live) redraw((x) => x + 1);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [k, movie, start, end]);
  return k ? (frameKeep.get(k) ?? null) : null;
}
/** ปุ่มคัดลอกภาพกับบันทึกภาพของภาพที่เลือก (Subtitle Edit มีในเมนูคลิกขวาของตาราง) · ผลสำเร็จหายเอง ผิดพลาดค้างจนกดปิด (สกิล save-status) */
export function ImgOut({ i, n }: { i: number; n: number }) {
  const [st, setSt] = useState<{ s: "busy" | "ok" | "bad"; m: string } | null>(null);
  useEffect(() => {
    if (st?.s !== "ok") return;
    const t = setTimeout(() => setSt(null), 4000);
    return () => clearTimeout(t);
  }, [st]);
  useOnChange([i], () => setSt(null));
  const w = window as unknown as { __ocrImgDry?: boolean; __ocrImgTarget?: string };
  const copy = async () => {
    setSt({ s: "busy", m: "" });
    try {
      await ocrApi.imageOut(i, "copy", null, import.meta.env.DEV && !!w.__ocrImgDry);
      setSt({ s: "ok", m: `คัดลอกภาพ ${n} แล้ว` });
    } catch (e) {
      setSt({ s: "bad", m: String(e) });
    }
  };
  const save = async () => {
    const p =
      import.meta.env.DEV && w.__ocrImgTarget
        ? `${w.__ocrImgTarget}/ภาพซับ ${n}.png`
        : await pickSave(`ภาพซับ ${n}.png`, "png", "ภาพ PNG");
    if (!p) return;
    setSt({ s: "busy", m: "" });
    try {
      const f = await ocrApi.imageOut(i, "save", p);
      setSt({ s: "ok", m: `บันทึกแล้ว ${baseName(f)}` });
    } catch (e) {
      setSt({ s: "bad", m: String(e) });
    }
  };
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-sm ocr-ic"
        title="คัดลอกภาพซับนี้"
        aria-label="คัดลอกภาพ"
        onClick={() => void copy()}
        data-ocr-copyimg
      >
        <IcCopy size={14} />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm ocr-ic"
        title="บันทึกภาพซับนี้เป็นไฟล์ PNG"
        aria-label="บันทึกภาพ"
        onClick={() => void save()}
        data-ocr-saveimg
      >
        <IbSave size={14} />
      </button>
      {st && st.s !== "busy" && (
        <span
          className={"small ocr-imgst " + st.s}
          title={st.m}
          data-ocr-imgst={st.s}
          onClick={() => {
            if (st.s === "bad") setSt(null);
          }}
        >
          {st.s === "ok" ? st.m : "ทำไม่สำเร็จ กดเพื่อปิด"}
        </span>
      )}
    </>
  );
}
export const baseName = (p: string) => p.split("/").pop()?.split(String.fromCharCode(92)).pop() ?? p;
