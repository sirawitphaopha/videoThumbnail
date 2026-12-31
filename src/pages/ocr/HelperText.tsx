/* ข้อความที่ตัวช่วยอ่านได้ ชี้ตัวอักษรที่ต่างจากตัวหลัก (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 173)
   ตัวที่ตัวหลักมีแต่ตัวช่วยไม่มี ขีดทับไว้ให้เห็นที่ · ใช้ทั้งแผงแก้และหน้าไล่ทีละจุด */
import { useMemo } from "react";
import { textDiff } from "../../lib/textDiff";

export default function HelperText({ main, helper }: { main: string; helper: string }) {
  const parts = useMemo(() => textDiff(main.replace(/\n/g, " "), helper.replace(/\n/g, " ")), [main, helper]);
  return (
    <span className="ocr-diff" data-ocr-diff>
      {parts.map((p, i) =>
        p.kind === "same" ? (
          p.text
        ) : p.kind === "gone" ? (
          <del key={i} title="ตัวช่วยไม่เห็นตัวนี้">
            {p.text}
          </del>
        ) : (
          <mark key={i} title="ตัวช่วยอ่านได้แบบนี้">
            {p.text}
          </mark>
        ),
      )}
    </span>
  );
}
