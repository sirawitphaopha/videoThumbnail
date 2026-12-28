/* สองแถวบนของช่องแก้บรรทัด ① ชั้น เวลาเริ่ม เวลาจบ ความยาว สลับเวลากับเลขเฟรม ② สไตล์ ตัวละคร เอฟเฟกต์ ระยะขอบ
   ความยาวพิมพ์แก้ได้ เปลี่ยนเวลาจบอย่างเดียวแบบ Aegisub (พี่กันเคาะว่าเอาตามที่แคลร์เสนอ) (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useState } from "react";
import type { SubDoc, SubEvent } from "../../lib/api";
import type { Tip } from "../../lib/codecAdv";
import { fmtTime, isAss, parseTime, snapMs } from "../../lib/subText";
import Dropdown from "../Dropdown";
import InfoTip from "../InfoTip";
import { Seg } from "../ui";
import { tip } from "../../lib/tips";
import ThaiInput from "../ThaiInput";
import type { EditBoxProps } from "./SubEditBox";
import { useOnChange } from "../../lib/useOnChange";

const ASS_TIP: Tip = tip("SubEditBox.ASS_TIP");
const TIME_TIP: Tip = tip("SubEditBox.TIME_TIP");

/** แปลงเวลาของช่องเป็นเลขเฟรมและกลับ (TimeEdit ของ Aegisub) · null = ช่องแสดงเป็นเวลา */
type FrameIO = { show: (ms: number) => number; set: (f: number) => number };

/** ช่องเวลา · พิมพ์แล้วยืนยันตอน Enter หรือออกจากช่อง · Esc คืนค่าเดิม · อ่านไม่ออกขอบแดง ไม่เปลี่ยนค่า */
function TimeField(p: {
  label: string;
  ms: number;
  doc: SubDoc;
  fio: FrameIO | null;
  onSet: (ms: number) => void;
  dur?: boolean;
  data: string;
}) {
  const show = p.fio
    ? String(p.fio.show(p.ms))
    : p.dur
      ? (p.ms / 1000).toFixed(isAss(p.doc) ? 2 : 3)
      : fmtTime(p.ms, p.doc.kind);
  const [text, setText] = useState(show);
  const [bad, setBad] = useState(false);
  useOnChange([show], () => {
    setText(show);
    setBad(false);
  });
  const commit = () => {
    const t = text.trim();
    const v = p.fio
      ? /^\d+$/.test(t)
        ? p.fio.set(parseInt(t, 10))
        : null
      : p.dur
        ? /^\d+(\.\d+)?$/.test(t)
          ? Math.round(parseFloat(t) * 1000)
          : null
        : parseTime(t);
    if (v == null) {
      setBad(true);
      return;
    }
    setBad(false);
    if (t !== show && v !== p.ms) p.onSet(v);
    else setText(show);
  };
  return (
    <label className="se-f">
      {p.label}
      <input
        className={"inp se-time" + (bad ? " err" : "")}
        value={text}
        inputMode="decimal"
        aria-invalid={bad || undefined}
        title={bad ? (p.fio ? "พิมพ์เป็นเลขเฟรม" : p.dur ? "พิมพ์เป็นวินาที เช่น 2.50" : "พิมพ์เวลาแบบ 0:01:02.50") : undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            setText(show);
            setBad(false);
          }
        }}
        data-se-time={p.data}
      />
    </label>
  );
}

type FieldsProps = Pick<EditBoxProps, "doc" | "ev" | "fr" | "frWhy" | "delayMs" | "unit" | "onUnit" | "onToAss"> & {
  ass: boolean;
  /** SRT ไม่มีช่องของ ASS บอกเหตุผล */
  noAss: string | undefined;
  /** สไตล์ที่บรรทัดนี้ใช้ */
  style: SubDoc["styles"][number] | undefined;
  set: (patch: Partial<SubEvent>, label: string, merge?: string) => void;
};
export default function SubEditFields(p: FieldsProps) {
  const { doc, ev, ass, noAss, style, set } = p,
    id = ev.id;
  // โหมดเฟรมแบบ Aegisub · เริ่มคือเฟรมแรกที่ซับขึ้น (START) จบคือเฟรมสุดท้ายที่ซับยังอยู่ (END) ความยาวคือจำนวนเฟรม
  // พิมพ์ความยาว n เฟรม เวลาจบ = เวลาจบของเฟรม (เฟรมเริ่ม + n − 1) แบบ subs_edit_box.cpp
  const fr = p.unit === "frame" ? p.fr : null;
  const d = p.delayMs;
  const fStart: FrameIO | null = fr && {
    show: (ms) => fr.frameAt(ms + d, "start"),
    set: (f) => fr.timeAt(f, "start") - d,
  };
  const fEnd: FrameIO | null = fr && { show: (ms) => fr.frameAt(ms + d, "end"), set: (f) => fr.timeAt(f, "end") - d };
  const fDur: FrameIO | null = fr && {
    show: () => fr.frameAt(ev.end + d, "end") - fr.frameAt(ev.start + d, "start") + 1,
    set: (n) => fr.timeAt(fr.frameAt(ev.start + d, "start") + Math.max(1, n) - 1, "end") - d - ev.start,
  };
  const setStart = (ms: number) => {
    const s = snapMs(ms, doc);
    set({ start: s, end: Math.max(s, ev.end) }, "แก้เวลาเริ่ม");
  };
  const setEnd = (ms: number) => {
    const e = snapMs(ms, doc);
    set({ end: e, start: Math.min(ev.start, e) }, "แก้เวลาจบ");
  };
  const setDur = (ms: number) => set({ end: snapMs(ev.start + Math.max(0, ms), doc) }, "แก้ความยาว");

  const actors = [...new Set(doc.events.map((e) => e.actor).filter(Boolean))].sort();

  return (
    <>
      <div className="se-erow">
        <span className="se-f se-no">
          บรรทัด <b data-se-no>{doc.events.findIndex((e) => e.id === id) + 1}</b>
        </span>
        {ass && (
          <label className="se-f">
            ชั้น
            <input
              className="inp se-num"
              type="number"
              value={ev.layer}
              min={0}
              onChange={(e) =>
                set({ layer: Math.max(0, parseInt(e.target.value || "0", 10) || 0) }, "แก้เลเยอร์", `layer:${id}`)
              }
              data-se-layer
            />
          </label>
        )}
        <TimeField label="เริ่ม" ms={ev.start} doc={doc} fio={fStart} onSet={setStart} data="start" />
        <TimeField label="จบ" ms={ev.end} doc={doc} fio={fEnd} onSet={setEnd} data="end" />
        <TimeField label="ยาว" ms={ev.end - ev.start} doc={doc} fio={fDur} onSet={setDur} dur data="dur" />
        <Seg
          small
          label="หน่วยเวลา"
          value={fr ? "frame" : "time"}
          onChange={p.onUnit}
          options={[
            { value: "time", label: "เวลา" },
            { value: "frame", label: "เฟรม", off: p.fr ? undefined : p.frWhy },
          ]}
        />
        <InfoTip title="เวลากับเฟรม" tip={TIME_TIP} />
      </div>
      <div className={"se-erow" + (ass ? "" : " se-off")} title={noAss}>
        <label className="se-f">
          สไตล์
          <Dropdown
            label="สไตล์"
            value={ev.style || (style?.fields[0] ?? "")}
            disabled={noAss ?? (doc.styles.length ? undefined : "ไฟล์นี้ไม่มีสไตล์")}
            options={(ass ? doc.styles : []).map((s) => ({ value: s.fields[0], label: s.fields[0] }))}
            onChange={(v) => set({ style: v }, "เปลี่ยนสไตล์")}
          />
        </label>
        <label className="se-f">
          ตัวละคร
          <ThaiInput
            className="se-actor"
            list="se-actors"
            value={ev.actor}
            disabled={!ass}
            onChange={(v) => set({ actor: v }, "แก้ตัวละคร", `actor:${id}`)}
            label="ตัวละคร"
            inputProps={{ "data-se-actor": "" }}
          />
        </label>
        <datalist id="se-actors">
          {actors.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        <label className="se-f">
          เอฟเฟกต์
          <ThaiInput
            className="se-effect"
            value={ev.effect}
            disabled={!ass}
            onChange={(v) => set({ effect: v }, "แก้เอฟเฟกต์", `effect:${id}`)}
            label="เอฟเฟกต์"
            inputProps={{ "data-se-effect": "" }}
          />
        </label>
        <span className="se-f">
          ระยะขอบ
          {(["marginL", "marginR", "marginV"] as const).map((k, i) => (
            <input
              key={k}
              className="inp se-num"
              type="number"
              value={ev[k]}
              disabled={!ass}
              aria-label={["ระยะขอบซ้าย", "ระยะขอบขวา", "ระยะขอบบนหรือล่าง"][i]}
              title={["ซ้าย", "ขวา", "บนหรือล่าง"][i]}
              onChange={(e) =>
                set({ [k]: parseInt(e.target.value || "0", 10) || 0 } as Partial<SubEvent>, "แก้ระยะขอบ", `${k}:${id}`)
              }
              data-se-margin={i}
            />
          ))}
        </span>
        <InfoTip title="ช่องของซับ ASS" tip={ASS_TIP} />
        {!ass && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={p.onToAss}
            title="เปลี่ยนซับนี้เป็น ASS ในหน้านี้ก่อน แล้วบันทึกเป็นไฟล์ .ass ใหม่ ไฟล์ SRT เดิมไม่ถูกแตะ"
            data-se-toass
          >
            เปลี่ยนเป็น ASS
          </button>
        )}
      </div>
    </>
  );
}
