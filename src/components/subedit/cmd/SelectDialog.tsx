/* หน้าต่างเลือกบรรทัด (dialog_selection.cpp ของ Aegisub) · ไม่แก้เอกสารเอง ส่งค่าให้หน้าแก้ซับ
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useRef, useState } from "react";
import type { Tip } from "../../../lib/codecAdv";
import { type MatchMode, type SelectOpts } from "../../../lib/subCmds";
import { tip } from "../../../lib/tips";
import Dialog from "../../Dialog";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../../ThaiInput";
import { Seg } from "../../ui";
import { FIELDS, load, save, Row, Sw, useFocusOpen, Status, useOnOpen } from "./cmdShared";

const MODE_TIP: Tip = tip("CmdDialogs.MODE_TIP");
type SelSt = Omit<SelectOpts, "find">;
const SEL_DEF: SelSt = {
  field: "text",
  mode: "contains",
  caseSens: false,
  invert: false,
  dialogue: true,
  comment: false,
  action: "set",
};

export function SelectDialog(p: {
  open: boolean;
  onClose: () => void;
  ass: boolean;
  onRun: (o: SelectOpts) => string;
}) {
  const [find, setFind] = useState("");
  const [o, setO] = useState<SelSt>(SEL_DEF);
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  useOnOpen(p.open, () => {
    setO(load("se-select", SEL_DEF));
    setMsg(null);
  });
  const run = () => {
    save("se-select", o);
    const r = p.onRun({ ...o, find });
    setMsg({ t: r, bad: r.startsWith("รูปแบบ") });
  };
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="menu"
      title="เลือกบรรทัด"
      width={600}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ปิด
          </button>
          <button type="button" className="btn btn-main" onClick={run} data-select-run>
            เลือก
          </button>
        </>
      }
    >
      <div
        className="se-dummy se-cdlg"
        data-select
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
            e.preventDefault();
            run();
          }
        }}
      >
        <Row label="คำที่หา">
          <ThaiInput
            className="se-dwide"
            value={find}
            onChange={setFind}
            label="คำที่หา"
            inputRef={first}
            inputProps={{ "data-select-find": "" }}
          />
        </Row>
        <Row label="ในช่อง">
          <Seg
            small
            label="ช่องที่หา"
            value={o.field}
            onChange={(v) => setO({ ...o, field: v })}
            options={FIELDS.map((f) => ({ ...f, off: !p.ass && f.value !== "text" ? "ซับ SRT มีแต่ข้อความ" : undefined }))}
          />
        </Row>
        <Row label="เทียบแบบ" tip={MODE_TIP}>
          <Seg
            small
            label="เทียบแบบ"
            value={o.mode}
            onChange={(v) => setO({ ...o, mode: v as MatchMode })}
            options={[
              { value: "contains", label: "มีคำนี้" },
              { value: "exact", label: "ตรงทั้งช่อง" },
              { value: "regex", label: "รูปแบบค้นหา" },
            ]}
          />
        </Row>
        <Row label="ตัวเลือก">
          <Sw on={o.caseSens} set={(v) => setO({ ...o, caseSens: v })} label="ตัวพิมพ์ใหญ่เล็กต้องตรง" />
          <Sw on={o.invert} set={(v) => setO({ ...o, invert: v })} label="เลือกบรรทัดที่ไม่ตรง" />
        </Row>
        <Row label="ชนิด">
          <Sw on={o.dialogue} set={(v) => setO({ ...o, dialogue: v })} label="บรรทัดซับ" />
          {p.ass && <Sw on={o.comment} set={(v) => setO({ ...o, comment: v })} label="บรรทัดความคิดเห็น" />}
        </Row>
        <Row label="ผลที่ได้">
          <Seg
            small
            label="ผลที่ได้"
            value={o.action}
            onChange={(v) => setO({ ...o, action: v })}
            options={[
              { value: "set", label: "เลือกใหม่" },
              { value: "add", label: "เพิ่มเข้าที่เลือก" },
              { value: "sub", label: "เอาออกจากที่เลือก" },
              { value: "and", label: "เฉพาะที่เลือกไว้แล้ว" },
            ]}
          />
        </Row>
        <Status msg={msg?.t ?? null} bad={msg?.bad} />
      </div>
    </Dialog>
  );
}
