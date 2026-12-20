/* หน้าต่างสั้นของหน้าแก้ซับ วางทับ (dialog_paste_over.cpp) ไปที่บรรทัดหรือเวลา เรียงบรรทัด · ไม่แก้เอกสารเอง ส่งค่าให้หน้าแก้ซับ
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useRef, useState } from "react";
import { OVER_FIELDS, type OverField, type SortKey } from "../../../lib/subCmds";
import Dialog from "../../Dialog";
import { Seg } from "../../ui";
import { Row, useFocusOpen, useOnOpen } from "./cmdShared";

const OVER_LABEL: Record<OverField, string> = {
  comment: "ความคิดเห็น",
  layer: "ชั้น",
  start: "เวลาเริ่ม",
  end: "เวลาจบ",
  style: "สไตล์",
  actor: "ตัวละคร",
  marginL: "ขอบซ้าย",
  marginR: "ขอบขวา",
  marginV: "ขอบบนล่าง",
  effect: "เอฟเฟกต์",
  text: "ข้อความ",
};
export function OverDialog(p: {
  open: boolean;
  onClose: () => void;
  ass: boolean;
  onRun: (f: Set<OverField>) => void;
}) {
  const [f, setF] = useState<Set<OverField>>(new Set(["text"]));
  useOnOpen(p.open, () => {
    try {
      setF(new Set(JSON.parse(localStorage.getItem("se-over") ?? '["text"]')));
    } catch {
      setF(new Set(["text"]));
    }
  });
  const list = OVER_FIELDS.filter((x) => p.ass || ["start", "end", "text"].includes(x));
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  const why = f.size ? null : "เลือกช่องที่จะวางทับก่อน";
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="วางทับ"
      width={560}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setF(new Set(list))}>
            เลือกทุกช่อง
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => {
              if (why) return;
              try {
                localStorage.setItem("se-over", JSON.stringify([...f]));
              } catch {
                /* ไม่มีที่เก็บ */
              }
              p.onRun(f);
              p.onClose();
            }}
            data-over-run
          >
            วางทับ
          </button>
        </>
      }
    >
      <div className="se-dummy se-cdlg" data-over>
        <div className="small se-dlgtext">บรรทัดที่คัดลอกไว้ทับบรรทัดที่กำลังแก้กับบรรทัดถัดลงไปทีละบรรทัด เฉพาะช่องที่ติ๊ก</div>
        <span className="se-dstyles">
          {list.map((x) => (
            <label key={x} className="se-dchk">
              <input
                type="checkbox"
                checked={f.has(x)}
                ref={x === list[0] ? first : undefined}
                onChange={(e) => {
                  const s = new Set(f);
                  if (e.target.checked) s.add(x);
                  else s.delete(x);
                  setF(s);
                }}
                data-over-field={x}
              />
              {OVER_LABEL[x]}
            </label>
          ))}
        </span>
      </div>
    </Dialog>
  );
}

export function GotoDialog(p: { open: boolean; onClose: () => void; onGo: (q: string) => boolean }) {
  const [q, setQ] = useState("");
  const [bad, setBad] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useFocusOpen(p.open, first);
  useOnOpen(p.open, () => {
    setQ("");
    setBad(false);
  });
  const go = () => {
    if (p.onGo(q)) p.onClose();
    else setBad(true);
  };
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="menu"
      title="ไปที่บรรทัดหรือเวลา"
      width={440}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ยกเลิก
          </button>
          <button type="button" className="btn btn-main" onClick={go} data-goto-go>
            ไป
          </button>
        </>
      }
    >
      <div
        className="se-dummy se-cdlg"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go();
          }
        }}
      >
        <Row label="ไปที่">
          <input
            data-digits
            className={"inp se-time" + (bad ? " err" : "")}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setBad(false);
            }}
            aria-label="เลขบรรทัดหรือเวลา"
            ref={first}
            data-goto-q
          />
        </Row>
        <div className="small se-dlgtext">
          {bad
            ? "ไม่เจอบรรทัดนั้น พิมพ์เลขบรรทัด เช่น 25 หรือเวลา เช่น 0:01:30.00"
            : "พิมพ์เลขบรรทัด เช่น 25 หรือเวลา เช่น 0:01:30.00 แล้วกด Enter"}
        </div>
      </div>
    </Dialog>
  );
}

export function SortDialog(p: {
  open: boolean;
  onClose: () => void;
  ass: boolean;
  selCount: number;
  onRun: (k: SortKey, onlySel: boolean) => void;
}) {
  const [k, setK] = useState<SortKey>("start");
  const [only, setOnly] = useState(false);
  const why = only && p.selCount < 2 ? "เลือกอย่างน้อยสองบรรทัดก่อน" : null;
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="work"
      title="เรียงบรรทัด"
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
            onClick={() => {
              if (!why) {
                p.onRun(k, only);
                p.onClose();
              }
            }}
            data-sort-run
          >
            เรียง
          </button>
        </>
      }
    >
      <div className="se-dummy se-cdlg" data-sort>
        <Row label="เรียงตาม">
          <Seg
            small
            label="เรียงตาม"
            value={k}
            onChange={setK}
            options={[
              { value: "start", label: "เวลาเริ่ม" },
              { value: "end", label: "เวลาจบ" },
              ...(p.ass
                ? [
                    { value: "style" as SortKey, label: "สไตล์" },
                    { value: "actor" as SortKey, label: "ตัวละคร" },
                    { value: "effect" as SortKey, label: "เอฟเฟกต์" },
                    { value: "layer" as SortKey, label: "ชั้น" },
                  ]
                : []),
            ]}
          />
        </Row>
        <Row label="บรรทัด">
          <Seg
            small
            label="บรรทัดที่เรียง"
            value={only ? "s" : "a"}
            onChange={(v) => setOnly(v === "s")}
            options={[
              { value: "a", label: "ทั้งไฟล์" },
              { value: "s", label: "เฉพาะที่เลือก" },
            ]}
          />
        </Row>
        <div className="small se-dlgtext">ค่าเท่ากันอยู่ลำดับเดิม เฉพาะที่เลือกเรียงแต่ละกลุ่มที่เลือกติดกันแยกกัน บรรทัดอื่นอยู่ที่เดิม</div>
      </div>
    </Dialog>
  );
}
