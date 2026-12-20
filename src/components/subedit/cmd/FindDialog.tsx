/* หน้าต่างค้นและแทนที่ (dialog_search_replace.cpp ของ Aegisub) · ไม่แก้เอกสารเอง ส่งค่าให้หน้าแก้ซับ
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useRef } from "react";
import type { Tip } from "../../../lib/codecAdv";
import { keyLabel } from "../../../lib/keymap";
import { type Field, type FindOpts } from "../../../lib/subCmds";
import { tip } from "../../../lib/tips";
import Dialog from "../../Dialog";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../../ThaiInput";
import { FIELDS, Row, Sw, useFocusOpen, Status } from "./cmdShared";

const FIND_TIP: Tip = tip("CmdDialogs.FIND_TIP");
export type FindSt = Omit<FindOpts, "find" | "replace">;
export const FIND_DEF: FindSt = {
  fields: ["text"],
  caseSens: false,
  regex: false,
  wholeWord: false,
  skipTags: false,
  skipComments: false,
  onlySel: false,
};

export function FindDialog(p: {
  open: boolean;
  replace: boolean;
  onClose: () => void;
  ass: boolean;
  find: string;
  repl: string;
  setFind: (s: string) => void;
  setRepl: (s: string) => void;
  opts: FindSt;
  setOpts: (o: FindSt) => void;
  msg: { t: string; bad: boolean } | null;
  onNext: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
}) {
  const o = p.opts,
    set = p.setOpts;
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  const tog = (f: Field, v: boolean) =>
    set({ ...o, fields: v ? [...new Set([...o.fields, f])] : o.fields.filter((x) => x !== f) });
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="menu"
      title={p.replace ? "ค้นและแทนที่" : "ค้นหา"}
      width={640}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ปิด
          </button>
          <span style={{ flex: 1 }} />
          {p.replace && (
            <button type="button" className="btn btn-ghost" onClick={p.onReplaceAll} data-find-all>
              แทนที่ทั้งหมด
            </button>
          )}
          {p.replace && (
            <button type="button" className="btn btn-ghost" onClick={p.onReplace} data-find-one>
              แทนที่
            </button>
          )}
          <button
            type="button"
            className="btn btn-main"
            onClick={p.onNext}
            title={`ค้นต่อไป (${keyLabel("sub.find-next")})`}
            data-find-next
          >
            ค้นต่อไป
          </button>
        </>
      }
    >
      <div
        className="se-dummy se-cdlg"
        data-find
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
            e.preventDefault();
            p.onNext();
          }
        }}
      >
        <Row label="คำที่ค้น" tip={FIND_TIP}>
          <ThaiInput
            className="se-dwide"
            value={p.find}
            onChange={(t) => p.setFind(t)}
            label="คำที่ค้น"
            inputRef={first}
            inputProps={{ "data-find-text": "" }}
          />
        </Row>
        {p.replace && (
          <Row label="แทนด้วย">
            <ThaiInput
              className="se-dwide"
              value={p.repl}
              onChange={(t) => p.setRepl(t)}
              label="แทนด้วย"
              inputProps={{ "data-find-repl": "" }}
            />
          </Row>
        )}
        <Row label="ในช่อง">
          <span className="se-dstyles">
            {FIELDS.filter((f) => p.ass || f.value === "text").map((f) => (
              <label key={f.value} className="se-dchk">
                <input
                  type="checkbox"
                  checked={o.fields.includes(f.value)}
                  onChange={(e) => tog(f.value, e.target.checked)}
                />
                {f.label}
              </label>
            ))}
          </span>
        </Row>
        <Row label="ตัวเลือก">
          <span className="se-dstyles">
            <Sw on={o.caseSens} set={(v) => set({ ...o, caseSens: v })} label="ตัวพิมพ์ใหญ่เล็กต้องตรง" />
            <Sw on={o.wholeWord} set={(v) => set({ ...o, wholeWord: v })} label="ตรงทั้งคำ" />
            <Sw on={o.regex} set={(v) => set({ ...o, regex: v })} label="รูปแบบค้นหา" />
            <Sw on={o.skipTags} set={(v) => set({ ...o, skipTags: v })} label="ข้ามแท็ก" />
            {p.ass && <Sw on={o.skipComments} set={(v) => set({ ...o, skipComments: v })} label="ข้ามบรรทัดความคิดเห็น" />}
            <Sw on={o.onlySel} set={(v) => set({ ...o, onlySel: v })} label="เฉพาะบรรทัดที่เลือก" />
          </span>
        </Row>
        <Status msg={p.msg?.t ?? null} bad={p.msg?.bad} />
      </div>
    </Dialog>
  );
}
