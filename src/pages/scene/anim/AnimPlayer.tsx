/* ภาพที่กำลังเล่น กับเส้นเวลาที่วิ่งตามใต้ภาพ (BUGS ข้อ 1357) · ภาพกับเวลามาจากเฟรมเดียวกัน จึงไม่เหลื่อม
   ขยับเส้นตรงที่ชิ้นเอง ไม่วาดหน้าต่างใหม่ทุกเฟรม */
import { useEffect, useRef, useState, type RefObject } from "react";
import { IbPlayLine } from "../../../components/icons";
import { clock1 } from "../../../lib/scene/scale";
import { openReel, playReel, type Reel } from "./animReel";
import type { Shown } from "./useAnimTry";

type Parts = { canvas: RefObject<HTMLCanvasElement | null>; run: RefObject<HTMLDivElement | null> };
/** replay เปลี่ยนคือเล่นใหม่ตั้งแต่ต้น · คืน plain เมื่ออ่านเวลาจากไฟล์นี้ไม่ได้ */
export function useAnimPlay(shown: Shown | null, replay: number): Parts & { plain: boolean } {
  const canvas = useRef<HTMLCanvasElement>(null),
    run = useRef<HTMLDivElement>(null),
    [failed, setFailed] = useState<string | null>(null),
    src = shown?.src;
  useEffect(() => {
    if (!shown) return;
    let live = true,
      reel: Reel | null = null;
    const { got, spec, w, h } = shown,
      move = (at: number) => {
        const row = run.current;
        if (!row) return;
        row.style.setProperty("--at", String(Math.min(1, at / got.seconds)));
        row.dataset.at = at.toFixed(3);
        row.querySelector("time")!.textContent = clock1(at * 1000);
      };
    const start = async () => {
      reel = await openReel(shown.src, spec.kind);
      if (!live) return reel.decoder.close();
      await playReel(reel, spec.loop, {
        live: () => live,
        frame: (image, at) => {
          const el = canvas.current,
            pen = el?.getContext("2d");
          if (!el || !pen) return;
          // ตั้งขนาดแล้วภาพหาย ตั้งเฉพาะตอนเปลี่ยน
          if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
          else pen.clearRect(0, 0, w, h);
          pen.drawImage(image, 0, 0, w, h);
          move(at);
        },
        end: () => move(got.seconds),
      });
    };
    start().catch(() => {
      if (live) setFailed(shown.src);
    });
    return () => {
      live = false;
      if (reel && reel.decoder.type) reel.decoder.close();
    };
  }, [shown, replay]);
  return { canvas, run, plain: !!src && failed === src };
}

type RunProps = {
  run: Parts["run"];
  /** ความยาวของภาพที่กำลังเล่น */
  seconds: number | null;
  /** ความยาวของไฟล์ที่จะได้ เมื่อที่เล่นเป็นแค่ตัวอย่าง */
  whole: number | null;
};
export function RunBar({ run, seconds, whole }: RunProps) {
  return (
    <div className="an-run" ref={run} data-an-run={seconds === null ? "wait" : whole ? "part" : "whole"}>
      <IbPlayLine size={13} />
      <time>{clock1(0)}</time>
      <span className="an-track" aria-hidden="true">
        <i />
      </span>
      {/* ปัดแบบเดียวกับป้ายข้าง ๆ ไม่งั้นเลขต่างกันหนึ่งในสิบ */}
      <span>{seconds === null ? "–" : clock1(Math.round(+seconds.toFixed(1) * 1000))}</span>
      {seconds !== null && whole !== null && (
        <b data-an-part>
          เล่น {seconds.toFixed(1)} วินาทีแรก ไฟล์ที่บันทึกยาว {whole.toFixed(1)} วินาที
        </b>
      )}
    </div>
  );
}
