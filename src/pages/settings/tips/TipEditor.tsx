/* ช่องแก้กล่อง ⓘ หนึ่งกล่องในหน้าตั้งค่าหมายเหตุ (BUGS ข้อ 490)
   แก้ได้ทุกช่อง หัวกล่อง ย่อหน้า แถวตัวเลือก ข้อดี ข้อเสีย แนะนำ (พี่กันเคาะ "แก้ได้หมด") ป้ายตัวแปร {ชื่อ} ย้ายหรือลบได้ (พี่กันเคาะ "แก้ได้")
   บันทึกแล้วเขียนกลับไฟล์ทะเบียนตัวจริง กล่องจริงทุกหน้าเปลี่ยนตาม มีเฉพาะโหมดพัฒนา ตัวติดตั้งของจริงดูได้อย่างเดียว
   ปุ่มบันทึกบอกทุกจังหวะตามสกิล save-status กำลังบันทึก บันทึกแล้ว (หายเอง) บันทึกไม่สำเร็จ (ค้างจนแก้ใหม่) */
import { useEffect, useRef, useState } from "react";
import { Phr } from "../../../components/ui";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495)
import ThaiInput from "../../../components/ThaiInput";
import { IcPlus, IcClose } from "../../../components/icons";
import { tipsApi } from "../../../lib/api";
import { setTipEntry, type TipEntry } from "../../../lib/tips";
import { cleanEntry, fileTextWith, type TipRow } from "./tipsList";
import { useOnChange } from "../../../lib/useOnChange";

type Row4 = [string, string, string, string];
const same = (a: TipEntry, b: TipEntry) => JSON.stringify(cleanEntry(a)) === JSON.stringify(cleanEntry(b));

function Area({
  label,
  value,
  onChange,
  attr,
  rows = 2,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  attr: string;
  rows?: number;
}) {
  return (
    <label className="tips-fld">
      <span className="tips-flbl">{label}</span>
      <textarea
        className="inp tips-ta"
        rows={Math.max(rows, value.split("\n").length)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...{ [attr]: "" }}
      />
    </label>
  );
}

export default function TipEditor({
  row,
  draft,
  setDraft,
}: {
  row: TipRow;
  draft: TipEntry;
  setDraft: (e: TipEntry | null) => void;
}) {
  const [st, setSt] = useState<{ s: "idle" | "busy" | "ok" | "err"; msg?: string }>({ s: "idle" });
  const okTimer = useRef(0);
  useOnChange([row.id], () => setSt({ s: "idle" }));
  useEffect(() => () => window.clearTimeout(okTimer.current), []);
  const dirty = !same(draft, row.e);
  const up = (p: Partial<TipEntry>) => {
    setDraft({ ...draft, ...p });
    if (st.s !== "busy") setSt({ s: "idle" });
  };
  const rows: Row4[] = draft.o ?? [];
  const upRow = (i: number, j: number, v: string) =>
    up({ o: rows.map((r, k) => (k === i ? (r.map((c, m) => (m === j ? v : c)) as Row4) : r)) });

  const save = async () => {
    if (!dirty || st.s === "busy") return;
    const e = cleanEntry(draft);
    if (!e.w.trim() && !e.o?.length) {
      setSt({ s: "err", msg: "กล่องต้องมีย่อหน้าหลักหรือหัวข้ออย่างน้อยหนึ่งอย่าง" });
      return;
    }
    setSt({ s: "busy" });
    try {
      await tipsApi.save(row.file, fileTextWith(row.file, row.id, e));
      setTipEntry(row.file, row.id, e);
      setDraft(null);
      setSt({ s: "ok" });
      window.clearTimeout(okTimer.current);
      okTimer.current = window.setTimeout(() => setSt((x) => (x.s === "ok" ? { s: "idle" } : x)), 2200);
    } catch (err) {
      setSt({ s: "err", msg: String(err) });
    }
  };

  const many = (row.e.uses?.length ?? 0) > 1 && !row.e.title;
  return (
    <div className="tips-edit" data-tips-edit={row.id}>
      <label className="tips-fld">
        <span className="tips-flbl">หัวกล่อง</span>
        <ThaiInput
          value={draft.title ?? ""}
          placeholder={row.e.sample ? `ตามจุดที่เปิด เช่น ${row.e.sample}` : "ตามจุดที่เปิด"}
          onChange={(v) => up({ title: v })}
          label="หัวกล่อง"
        />
      </label>
      {(many || row.e.sample) && (
        <div className="small tips-warn" data-tips-many>
          <Phr>หัวกล่องนี้เปลี่ยนตามจุดที่เปิด ถ้าตั้งหัวกล่องที่นี่ ทุกจุดจะใช้หัวเดียวกัน</Phr>
        </div>
      )}
      <Area label="ย่อหน้าหลัก" value={draft.w} onChange={(w) => up({ w })} attr="data-tips-w" rows={3} />
      {rows.map((r, i) => (
        <div key={i} className="tips-orow" data-tips-orow={i}>
          <div className="tips-orow-h">
            <span className="tips-flbl">{`หัวข้อที่ ${i + 1}`}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label={`ลบหัวข้อที่ ${i + 1}`}
              title="ลบหัวข้อนี้"
              onClick={() => up({ o: rows.filter((_, k) => k !== i) })}
              data-tips-odel={i}
            >
              <IcClose />
            </button>
          </div>
          <ThaiInput value={r[0]} placeholder="ชื่อหัวข้อ" onChange={(v) => upRow(i, 0, v)} label={`ชื่อหัวข้อที่ ${i + 1}`} />
          <textarea
            className="inp tips-ta"
            rows={Math.max(2, r[1].split("\n").length)}
            value={r[1]}
            placeholder="ความหมาย"
            onChange={(e) => upRow(i, 1, e.target.value)}
            aria-label={`ความหมายของหัวข้อที่ ${i + 1}`}
          />
          <div className="tips-pc">
            <ThaiInput
              value={r[2]}
              placeholder="ข้อดี (เว้นว่างได้)"
              onChange={(v) => upRow(i, 2, v)}
              label={`ข้อดีของหัวข้อที่ ${i + 1}`}
            />
            <ThaiInput
              value={r[3]}
              placeholder="ข้อเสีย (เว้นว่างได้)"
              onChange={(v) => upRow(i, 3, v)}
              label={`ข้อเสียของหัวข้อที่ ${i + 1}`}
            />
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-ghost btn-sm tips-addrow"
        onClick={() => up({ o: [...rows, ["", "", "", ""]] })}
        data-tips-oadd
      >
        <IcPlus size={15} />
        เพิ่มหัวข้อ
      </button>
      <Area label="ข้อดี" value={draft.p ?? ""} onChange={(p) => up({ p })} attr="data-tips-p" />
      <Area label="ข้อเสีย" value={draft.c ?? ""} onChange={(c) => up({ c })} attr="data-tips-c" />
      <Area label="แนะนำ" value={draft.r ?? ""} onChange={(r) => up({ r })} attr="data-tips-r" />
      {row.e.vars?.length ? (
        <div className="small tips-vars" data-tips-vars>
          <Phr>{`ป้ายตัวแปร ${row.e.vars.map((v) => `{${v}}`).join(" ")} โปรแกรมเติมค่าจริงตอนเปิดกล่อง ย้ายหรือลบป้ายได้`}</Phr>
        </div>
      ) : null}
      <div className="tips-act">
        <button
          type="button"
          className={"btn btn-sm " + (dirty ? "btn-ghost" : "btn-wait")}
          aria-disabled={!dirty || undefined}
          title={dirty ? "ทิ้งที่แก้ กลับเป็นข้อความที่บันทึกไว้" : "ยังไม่ได้แก้อะไร"}
          onClick={() => {
            if (dirty) {
              setDraft(null);
              setSt({ s: "idle" });
            }
          }}
          data-tips-revert
        >
          กลับข้อความเดิม
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (dirty && st.s !== "busy" ? "btn-main" : "btn-wait")}
          aria-disabled={!dirty || st.s === "busy" || undefined}
          title={
            st.s === "busy"
              ? "กำลังเขียนไฟล์ทะเบียน"
              : dirty
                ? `เขียนลงไฟล์ทะเบียน src/lib/tips/${row.file}.json`
                : "ยังไม่ได้แก้อะไร"
          }
          onClick={() => void save()}
          data-tips-save={st.s}
        >
          {st.s === "busy" ? "กำลังบันทึก…" : st.s === "ok" ? "บันทึกแล้ว" : "บันทึกลงทะเบียน"}
        </button>
      </div>
      {st.s === "err" && (
        <div className="stat warn tips-err" role="alert" data-tips-err>
          <Phr>{`บันทึกไม่สำเร็จ ${st.msg ?? ""}`}</Phr>
        </div>
      )}
    </div>
  );
}
