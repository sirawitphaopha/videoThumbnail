/* ภาพตัวอย่างของผลที่จะได้
   แยกจาก useIcvRun.ts ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useRef } from "react";
import { imgApi, inApp, type ImgReq } from "../../lib/api";
import { EXT } from "./icvData";
import { readFail } from "./icvReq";
import type { Icv0 } from "./icvCtx";

/** blocked เหตุผลที่แปลงไม่ได้ตอนนี้ ขึ้นแทนภาพ */
export function useIcvPreview(hk: Icv0, req: ImgReq, blocked: string | undefined) {
  const { idx, opts, p, run, seq: seqRef, setBdBad, setPrev, tools } = hk;
  // ภาพตัวอย่างของผลที่จะได้ · แปลงจริงทั้งไฟล์ด้วยตัวเลือกเดียวกัน รอหยุดปรับ 600 มิลลิวินาที · เปลี่ยนแค่ภาพที่ดู ฝั่ง Rust ใช้ผลเดิม
  const prevKey = JSON.stringify({ ...req, target: EXT[opts.out] });
  const lastKey = useRef("");
  useEffect(() => {
    if (!p.open || !inApp || run) return;
    if (blocked) {
      setPrev({ s: "fail", err: blocked });
      return;
    }
    const my = ++seqRef.current;
    // เปลี่ยนแค่ภาพที่ดู ขอทันที (ฝั่ง Rust มีผลอยู่แล้ว) · เปลี่ยนตัวเลือกรอหยุดปรับ 600 มิลลิวินาที
    const wait = lastKey.current === prevKey ? 0 : 600;
    lastKey.current = prevKey;
    setPrev((o) => ({ s: "busy", data: o.data }));
    const tm = setTimeout(() => {
      imgApi.preview(req, idx).then(
        (r) => {
          if (seqRef.current === my) setPrev({ s: "done", data: r });
        },
        (e) => {
          if (seqRef.current !== my) return;
          const m = String(e);
          if (req.engine === "bdsup" && readFail(m)) {
            setBdBad(true);
            if (tools?.seconvOk) {
              setPrev((o) => ({ s: "busy", data: o.data }));
              return;
            }
          }
          setPrev({ s: "fail", err: m });
        },
      );
    }, wait);
    return () => clearTimeout(tm);
  }, [prevKey, idx, p.open, tools]); // eslint-disable-line react-hooks/exhaustive-deps
}
