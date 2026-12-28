/* บันทึกในหัวไฟล์ หน้าตาแบบโค้ดจริง พื้นเหลืองคงที่ ไม่เปลี่ยนตามธีมช่องโค้ด (BUGS ข้อ 1225.7) */
import { useMemo } from "react";
import type { Card } from "../cardData";
import { codeTheme, paint } from "./codeLook";
import { inkLines, type Bit } from "./ink";
import { Bits } from "./Lines";
import { headLines } from "./rows";
import { closedWhy, extOf, isImage, type Got } from "./useCode";

const PAPER = paint(codeTheme("solarized"));
/** ความเห็นไม่ได้อยู่บนสุด หรือเปิดไฟล์ไม่ได้ ใช้ข้อความที่ตัวนับเก็บมาแทน */
export default function Notes({ c, got }: { c: Card; /** เนื้อไฟล์ null คือกำลังเปิด */ got: Got | null }) {
  const lines = useMemo((): Bit[][] => {
    const head = got?.text ? headLines(inkLines(got.text, extOf(c))) : [];
    return head.length ? head : c.notes.map((s): Bit[] => [["c", s]]);
  }, [got, c]);
  /** กำลังเปิดไฟล์ จองที่ไว้ก่อน ไม่ให้เห็นข้อความสำรองแวบหนึ่งแล้วเปลี่ยน */
  const wait = !got && !isImage(c) && !closedWhy(c);
  if (!lines.length) return <p className="fc-none">ไฟล์นี้ไม่ได้เขียนบันทึกไว้ที่หัวไฟล์</p>;
  return (
    <pre className={"fc-headnote" + (wait ? " wait" : "")} style={PAPER} data-fc-headnote>
      {lines.map((bits, i) => (
        <code key={i}>
          <Bits bits={bits} />
        </code>
      ))}
    </pre>
  );
}
