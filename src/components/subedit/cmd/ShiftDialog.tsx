/* หน้าต่างเลื่อนเวลา (dialog_shift_times.cpp ของ Aegisub) · ไม่แก้เอกสารเอง ส่งค่าให้หน้าแก้ซับ
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useRef, useState } from "react";
import type { SubDoc } from "../../../lib/api";
import type { Tip } from "../../../lib/codecAdv";
import { type ShiftOpts } from "../../../lib/subCmds";
import { fmtTime, parseTime } from "../../../lib/subText";
import { tip } from "../../../lib/tips";
import Dialog from "../../Dialog";
import { Seg } from "../../ui";
import { load, save, num, Row, useFocusOpen, useOnOpen } from "./cmdShared";

const SHIFT_TIP: Tip = tip("CmdDialogs.SHIFT_TIP");
export type ShiftHist = ShiftOpts & { at: string; n: number };
const SH_DEF: ShiftOpts = { byTime: true, amount: 0, back: false, affect: 0, times: 0 };

export function ShiftDialog(p: {
  open: boolean;
  onClose: () => void;
  frames: boolean;
  selCount: number;
  kind: SubDoc["kind"];
  onRun: (o: ShiftOpts) => number;
}) {
  const [o, setO] = useState<ShiftOpts>(SH_DEF);
  const [txt, setTxt] = useState("");
  const [hist, setHist] = useState<ShiftHist[]>([]);
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  useOnOpen(p.open, () => {
    const v = load("se-shift", SH_DEF);
    const f = { ...v, byTime: v.byTime || !p.frames };
    setO(f);
    setTxt(f.byTime ? fmtTime(f.amount, p.kind) : String(f.amount));
    try {
      setHist(JSON.parse(localStorage.getItem("se-shift-hist") ?? "[]"));
    } catch {
      setHist([]);
    }
  });
  const amount = o.byTime ? parseTime(txt) : num(txt);
  const why =
    amount == null
      ? o.byTime
        ? "พิมพ์เวลาแบบ 0:00:01.50"
        : "พิมพ์จำนวนเฟรม"
      : amount === 0
        ? "ใส่ระยะที่จะเลื่อนก่อน"
        : o.affect !== 0 && !p.selCount
          ? "ยังไม่ได้เลือกบรรทัด"
          : null;
  const run = () => {
    if (why || amount == null) return;
    const opts = { ...o, amount: Math.abs(amount) };
    const n = p.onRun(opts);
    save("se-shift", opts);
    const h = [
      { ...opts, at: new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }), n },
      ...hist,
    ].slice(0, 10);
    try {
      localStorage.setItem("se-shift-hist", JSON.stringify(h));
    } catch {
      /* ไม่มีที่เก็บ */
    }
    p.onClose();
  };
  const desc = (h: ShiftHist) =>
    `${h.at} ${h.back ? "ถอยหลัง" : "ไปข้างหน้า"} ${h.byTime ? fmtTime(h.amount, p.kind) : `${h.amount} เฟรม`} ${["ทุกบรรทัด", "บรรทัดที่เลือก", "ตั้งแต่ที่เลือกลงไป"][h.affect]} ${["", "เฉพาะเริ่ม", "เฉพาะจบ"][h.times]} ${h.n} บรรทัด`.replace(
      /\s+/g,
      " ",
    );
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="เลื่อนเวลา"
      width={600}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={run}
            data-shift-run
          >
            เลื่อนเวลา
          </button>
        </>
      }
    >
      <div
        className="se-dummy se-cdlg"
        data-shift
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
            e.preventDefault();
            run();
          }
        }}
      >
        <Row label="เลื่อนเป็น" tip={SHIFT_TIP}>
          <Seg
            small
            label="เลื่อนเป็น"
            value={o.byTime ? "t" : "f"}
            onChange={(v) => {
              setO({ ...o, byTime: v === "t" });
              setTxt(v === "t" ? fmtTime(0, p.kind) : "0");
            }}
            options={[
              { value: "t", label: "เวลา" },
              { value: "f", label: "เฟรม", off: p.frames ? undefined : "ยังไม่มีวิดีโอ จึงไม่รู้เวลาของแต่ละเฟรม" },
            ]}
          />
          <input
            data-digits
            className={"inp se-time" + (amount == null ? " err" : "")}
            value={txt}
            onChange={(e) => setTxt(e.target.value)}
            aria-label="ระยะที่เลื่อน"
            ref={first}
            data-shift-amount
          />
          <Seg
            small
            label="ทิศ"
            value={o.back ? "b" : "f"}
            onChange={(v) => setO({ ...o, back: v === "b" })}
            options={[
              { value: "f", label: "ไปข้างหน้า" },
              { value: "b", label: "ถอยหลัง" },
            ]}
          />
        </Row>
        <Row label="บรรทัด">
          <Seg
            small
            label="บรรทัดที่เลื่อน"
            value={String(o.affect)}
            onChange={(v) => setO({ ...o, affect: Number(v) as 0 | 1 | 2 })}
            options={[
              { value: "0", label: "ทุกบรรทัด" },
              { value: "1", label: "ที่เลือก" },
              { value: "2", label: "ตั้งแต่ที่เลือกลงไป" },
            ]}
          />
        </Row>
        <Row label="เวลา">
          <Seg
            small
            label="เวลาที่เลื่อน"
            value={String(o.times)}
            onChange={(v) => setO({ ...o, times: Number(v) as 0 | 1 | 2 })}
            options={[
              { value: "0", label: "ทั้งเริ่มและจบ" },
              { value: "1", label: "เฉพาะเริ่ม" },
              { value: "2", label: "เฉพาะจบ" },
            ]}
          />
        </Row>
        {hist.length > 0 && (
          <div className="se-dhist" data-shift-hist>
            <div className="small">ที่เคยเลื่อน กดเพื่อใช้ค่าเดิม</div>
            {hist.map((h, i) => (
              <button
                key={i}
                type="button"
                className="se-vmi"
                onClick={() => {
                  setO(h);
                  setTxt(h.byTime ? fmtTime(h.amount, p.kind) : String(h.amount));
                }}
              >
                {desc(h)}
              </button>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
