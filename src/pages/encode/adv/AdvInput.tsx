/* ตัวควบคุมของหนึ่งช่องตามชนิดของค่า (BUGS ข้อ 1075) · ทุกชนิดรับและส่งเป็นข้อความแบบที่ตัวเข้ารหัสรับ
   ไม่ได้ตั้งแสดงค่าที่ตัวเข้ารหัสใช้จริงแบบจาง ตั้งแล้วแสดงเข้ม */
import Dropdown from "../../../components/Dropdown";
import { IbTable, IbTick, IcFolder } from "../../../components/icons";
import ThaiInput from "../../../components/ThaiInput";
import { Range, Switch } from "../../../components/ui";
import { sayValue, type AdvField } from "../../../lib/encode/advFields";
import type { FieldChoice } from "../../../lib/encode/fields";
import { pickAdvFile, pickAdvSave } from "../pick";
import { fieldMark, UNSET_MARK, wordMark } from "./advMarks";
import AdvNum from "./AdvNum";
import type { RowState } from "./advRowState";

export type AdvActs = {
  type: (f: AdvField, text: string) => void;
  unset: (f: AdvField) => void;
  reset: (f: AdvField) => void;
  /** เปิดหน้าต่างแก้ตาราง */
  grid: (f: AdvField) => void;
  goto: (name: string) => void;
  /** สลับไปตัวเข้ารหัสที่มีค่านี้ */
  swap: (f: AdvField) => void;
  /** เปิดห้องลองค่าของช่องนี้ */
  lab: (f: AdvField) => void;
};
type Props = { s: RowState; act: AdvActs; speed: boolean };
const nameOf = (f: AdvField) => f.label ?? f.name;

export default function AdvInput({ s, act, speed }: Props) {
  const { field, text } = s;
  return (
    <span className="adv-ctl" data-adv-in data-kind={field.many ? "many" : field.kind} data-set={text ? "" : undefined}>
      {speed && <Speed s={s} act={act} />}
      <Control s={s} act={act} />
    </span>
  );
}

function Control({ s, act }: Omit<Props, "speed">) {
  const { field: f, text, used, kind, why } = s,
    bad = kind === "bad" && !!why,
    type = (v: string) => act.type(f, v),
    word = f.words?.find((w) => w.value === text);
  switch (f.kind) {
    case "switch": {
      const now = text || used || f.def,
        on = now === (f.on ?? "1") || now === "เปิด";
      return (
        <>
          <Switch on={on} label={nameOf(f)} onChange={(v) => type(v ? (f.on ?? "1") : (f.off ?? "0"))} />
          <span className="adv-said">{on ? "เปิด" : "ปิด"}</span>
        </>
      );
    }
    case "choice":
      return f.many ? <Many s={s} onType={type} /> : <Choice s={s} act={act} />;
    case "number":
      return (
        <>
          <AdvNum
            text={word ? "" : text}
            used={word ? word.value : f.words?.some((w) => w.value === used) ? "" : used}
            label={nameOf(f)}
            unit={f.unit}
            min={f.min}
            max={f.max}
            step={f.step}
            bad={bad}
            onType={type}
          />
          <Words s={s} act={act} />
        </>
      );
    case "parts": {
      const cut = f.join ?? ":",
        now = word ? [] : text.split(cut),
        old = used.split(cut);
      if (word) return <Words s={s} act={act} />;
      return (
        <>
          {f.parts?.map((p, i) => (
            <AdvNum
              key={p.name}
              text={text ? (now[i] ?? "") : ""}
              used={old[i] ?? ""}
              lead={p.name}
              label={`${f.name} ${p.name}`}
              min={p.min}
              max={p.max}
              step={p.step}
              bad={bad}
              onType={(v) =>
                type(f.parts!.map((_, j) => (j === i ? v : text ? (now[j] ?? "") : old[j] || "0")).join(cut))
              }
              marks={{ "data-adv-part": p.name }}
            />
          ))}
          <Words s={s} act={act} bare />
        </>
      );
    }
    case "matrix": {
      const side = Math.sqrt(f.size ?? 16);
      return (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => act.grid(f)} data-adv-grid>
          <IbTable size={14} />
          {text ? "แก้ตาราง" : "ตั้งตาราง"} {side} × {side}
        </button>
      );
    }
    case "file": {
      const browse = f.writes ? "ตั้งชื่อไฟล์ใหม่" : "เลือกไฟล์จากเครื่อง";
      const pick = f.writes ? pickAdvSave : pickAdvFile;
      return (
        <>
          <TextBox s={word ? { ...s, text: "" } : s} onType={type} bad={bad}>
            <button
              type="button"
              className="icon-btn"
              aria-label={browse}
              title={browse}
              onClick={() => void pick(f.name).then((path) => path && type(path))}
              data-adv-browse
            >
              <IcFolder size={15} />
            </button>
          </TextBox>
          <Words s={s} act={act} />
        </>
      );
    }
    default:
      return <TextBox s={s} onType={type} bad={bad} />;
  }
}

function TextBox({
  s: { field, text, used },
  onType,
  bad,
  children,
}: {
  s: RowState;
  onType: (v: string) => void;
  bad: boolean;
  children?: React.ReactNode;
}) {
  return (
    <ThaiInput
      className="adv-text"
      fontSize={13}
      value={text}
      onChange={onType}
      label={nameOf(field)}
      placeholder={used}
      selectOnFocus
      title={text || undefined}
      err={bad}
      actions={children}
    />
  );
}

/** ตัวเลือกแรกคือไม่ตั้ง บอกด้วยว่าตัวเข้ารหัสจะใช้อะไร */
function Choice({ s: { field: f, text, shown }, act }: Omit<Props, "speed">) {
  const mark = fieldMark(f),
    must = f.bind === "rate.mode";
  const unset: FieldChoice = { value: "", label: f.bind ? shown : "ไม่ตั้ง" };
  return (
    <span className={"adv-pick" + (text ? "" : " dim")}>
      <Dropdown
        stretch
        portal
        label={nameOf(f)}
        value={text}
        options={[
          ...(must ? [] : [{ ...unset, icon: UNSET_MARK, note: f.bind ? undefined : `ใช้ ${shown}` }]),
          ...(f.choices ?? []).map((c) => ({ ...c, icon: mark })),
        ]}
        icon={mark}
        display={() => (text ? sayValue(f, text) : shown)}
        onChange={(v) => (v ? act.type(f, v) : act.unset(f))}
      />
    </span>
  );
}

/** เลือกได้หลายตัว none กับ all เลือกแล้วตัวอื่นออกหมด */
const ALONE = ["none", "all"];
function Many({ s: { field: f, text, used }, onType }: { s: RowState; onType: (v: string) => void }) {
  const now = (text || used).split(",").filter(Boolean);
  const flip = (v: string) => {
    if (ALONE.includes(v)) return onType(v);
    const rest = now.filter((x) => !ALONE.includes(x) && x !== v),
      next = now.includes(v) ? rest : [...rest, v];
    // เรียงตามรายการเสมอ กดสลับลำดับแล้วได้ค่าเดียวกัน
    return onType(
      (f.choices ?? [])
        .map((c) => c.value)
        .filter((c) => next.includes(c))
        .join(",") || "none",
    );
  };
  return (
    <span className={"adv-many" + (text ? "" : " dim")}>
      {f.choices?.map((c) => (
        <button
          key={c.value}
          type="button"
          className={"adv-word" + (now.includes(c.value) ? " on" : "")}
          aria-pressed={now.includes(c.value)}
          title={c.label}
          onClick={() => flip(c.value)}
          data-adv-many={c.value}
        >
          <IbTick size={11} />
          {c.value}
        </button>
      ))}
    </span>
  );
}

/** คำพิเศษที่ช่องรับนอกจากตัวเลข ตัวเดียวเป็นปุ่ม หลายตัวเป็นดรอปดาวน์ · bare ที่แคบ เหลือแค่ไอคอนจนกว่าจะเลือก */
function Words({ s: { field: f, text, used }, act, bare }: Omit<Props, "speed"> & { bare?: boolean }) {
  const { words = [] } = f,
    on = words.find((w) => w.value === text),
    flip = (v: string) => (on?.value === v ? act.unset(f) : act.type(f, v));
  if (!words.length) return null;
  if (words.length > 1)
    return (
      <span className={"adv-words" + (on ? "" : " dim")} data-adv-words>
        <Dropdown
          stretch
          portal
          label={`${f.wordsName ?? "คำพิเศษ"} ของ ${nameOf(f)}`}
          value={on?.value ?? ""}
          options={words.map((w) => ({ ...w, icon: wordMark(w.label) }))}
          icon={wordMark(on?.label ?? "อัตโนมัติ")}
          display={() => on?.label ?? f.wordsName ?? "คำพิเศษ"}
          onChange={flip}
        />
      </span>
    );
  const w = words[0]!,
    // ยังไม่ได้ตั้งแต่ตัวเข้ารหัสใช้คำนี้อยู่แล้ว ปุ่มขึ้นจาง ๆ ว่าเป็นค่านี้
    given = !text && used === w.value;
  return (
    <button
      type="button"
      className={"adv-word" + (on ? " on" : given ? " on dim" : "")}
      aria-pressed={!!on}
      aria-label={w.label}
      title={bare ? w.label : `${w.label} ส่งค่า ${w.value}`}
      onClick={() => flip(w.value)}
      data-adv-word={w.value}
    >
      {wordMark(w.label)}
      {(!bare || on) && w.label}
    </button>
  );
}

/** แถบเลื่อนของค่าความเร็ว คู่กับช่องเลือก (รายงานข้อ 15.1.2) */
function Speed({ s: { field: f, text, used }, act }: Omit<Props, "speed">) {
  const steps =
      f.choices?.map((c) => c.value) ??
      Array.from({ length: (f.max ?? 0) - (f.min ?? 0) + 1 }, (_, i) => String((f.min ?? 0) + i)),
    at = steps.indexOf(text || used);
  return (
    <span className={"adv-speed" + (text ? "" : " dim")}>
      <Range
        value={Math.max(0, at)}
        min={0}
        max={steps.length - 1}
        ticks={steps.map((_, i) => i)}
        label={`แถบเลื่อน ${nameOf(f)}`}
        format={(i) => steps[i] ?? ""}
        onChange={(i) => act.type(f, steps[i] ?? "")}
      />
    </span>
  );
}
