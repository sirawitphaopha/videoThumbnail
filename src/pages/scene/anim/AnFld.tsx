/* หนึ่งช่องในหน้าต่างทำภาพเคลื่อนไหว ชื่อทางซ้าย ตัวควบคุมตรงกลาง เพดานทางขวา (BUGS ข้อ 1113)
   ช่องที่ชนิดนี้ไม่ใช้ไม่ซ่อน อยู่ที่เดิมแบบจางและบอกเหตุผลตอนชี้ สลับชนิดแล้วแถวจึงไม่กระโดด */
import { startTransition, useState } from "react";
import Dropdown from "../../../components/Dropdown";
import type { DdOption } from "../../../components/dropdown/types";
import { IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Range, Switch } from "../../../components/ui";
import type { Tip } from "../../../lib/codecAdv";
import NumBox from "../../encode/NumBox";
import { markOf } from "../../encode/picture/picMarks";
import { num } from "./animMarks";

type Common = {
  /** ชื่อช่องเดียวกับใน AnimSpec · แถวลูกของช่องอื่นไม่ต้องส่ง */
  f?: string;
  icon: React.ReactNode;
  label: string;
  tip?: Tip;
  /** เหตุผลที่ช่องนี้ใช้ไม่ได้ตอนนี้ */
  off?: string | false;
};
export default function AnFld({ f, icon, label, tip, off, side, children }: Common & Slots) {
  return (
    <div
      className={"picf an-f" + (off ? " off" : "")}
      title={off || undefined}
      aria-disabled={off ? true : undefined}
      data-an-f={f}
    >
      <span className="enc-qlabel">
        {icon}
        {label}
        {tip && <InfoTip title={label} tip={tip} />}
      </span>
      <span className="picf-ctl" inert={!!off}>
        {children}
      </span>
      {side}
    </div>
  );
}
type Slots = { /** ข้างช่อง เพดานหรือคำบอก */ side?: React.ReactNode; children: React.ReactNode };

type PickProps<T extends string> = Common & { value: T; options: DdOption<T>[]; onChange: (v: T) => void };
export function AnPick<T extends string>({ value, options, onChange, ...rest }: PickProps<T>) {
  return (
    <AnFld {...rest}>
      <Dropdown
        stretch
        portal
        label={rest.label}
        value={value}
        options={options}
        icon={markOf(options, value) ?? rest.icon}
        onChange={onChange}
      />
    </AnFld>
  );
}
export function AnFlag({ on, onChange, ...rest }: Common & { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <AnFld {...rest}>
      <Switch on={on} label={rest.label} onChange={onChange} />
    </AnFld>
  );
}

/** แถบเลื่อนตามมือทันที ส่วนที่เหลือของหน้าต่างวาดตามทีหลังตอนว่าง ลากแล้วจึงไม่หน่วง */
function useLive(value: number, onChange: (v: number) => void) {
  const [live, setLive] = useState<number | null>(null);
  if (live !== null && live === value) setLive(null);
  const set = (v: number) => {
    setLive(v);
    startTransition(() => onChange(v));
  };
  return [live ?? value, set] as const;
}

type NumProps = Common & {
  value: number;
  min: number;
  max: number;
  unit?: string;
  digits?: number;
  step?: number;
  /** ทำไมถึงได้แค่เพดานนี้ ขึ้นตอนชี้ที่เพดาน */
  why?: string;
  /** ข้อความข้างช่องแทนเพดาน เช่นเวลาของเฟรม · เลยเพดานแล้วยังบอกเพดาน */
  note?: React.ReactNode;
  /** มีแถบเลื่อนด้วย */
  slide?: boolean;
  /** แถวลูกอยู่ในช่องไหน */
  part?: string;
  onChange: (v: number) => void;
};
type Over = { typed: number; edge: number };

/** ช่องตัวเลขที่หยุดที่เพดาน พิมพ์เกินแล้วช่องได้เท่าเพดาน และข้างช่องบอกว่าเพราะอะไร จนกว่าจะพิมพ์ใหม่ */
export function AnNum(p: NumProps) {
  const { value, min, max, unit, digits, step = 1, why, note, slide, part, onChange, ...rest } = p,
    [shown, setLive] = useLive(value, onChange),
    [over, setOver] = useState<Over | null>(null),
    // เพดานเปลี่ยนไปแล้ว หรือค่าไม่อยู่ที่ขอบแล้ว คำบอกเดิมไม่จริงอีก
    hit = over && (over.edge === max || over.edge === min) && value === over.edge ? over : null;
  /** ดูเลขที่พิมพ์ก่อนช่องปัดเข้าเพดาน */
  const look = (e: React.SyntheticEvent) => {
    const typed = Number.parseFloat((e.target as HTMLInputElement).value.replace(/,/g, ""));
    if (Number.isNaN(typed)) return;
    if (typed > max) setOver({ typed, edge: max });
    else if (typed < min) setOver({ typed, edge: min });
    else if (over && typed !== over.edge) setOver(null);
  };
  const side = (
    <small
      className={"an-cap" + (hit ? " hit" : "")}
      title={hit ? `พิมพ์ ${num(hit.typed)} จึงใช้ ${num(hit.edge)} ${why ?? ""}` : why}
      role={hit ? "status" : undefined}
      data-an-why={hit ? (part ?? rest.f) : undefined}
    >
      {hit && <IcWarn size={13} />}
      {hit ? `${hit.edge === max ? "เพดาน" : "ต่ำสุด"} ${num(hit.edge)}` : (note ?? `ไม่เกิน ${num(max)}`)}
    </small>
  );
  return (
    <AnFld {...rest} side={side}>
      {slide && (
        <span className="picf-range">
          <Range value={shown} min={min} max={max} label={rest.label} onChange={setLive} />
        </span>
      )}
      <span
        className="an-num"
        onBlurCapture={look}
        onKeyDownCapture={(e) => {
          if (e.key === "Enter") look(e);
        }}
      >
        <NumBox
          value={shown}
          min={min}
          max={max}
          digits={digits}
          label={rest.label}
          step={step}
          onCommit={onChange}
          mark="data-an-in"
        />
        <Unit>{unit}</Unit>
      </span>
    </AnFld>
  );
}

/** หน่วยอยู่นอกช่อง มีที่ของมันทุกแถว ช่องจึงกว้างเท่ากันและตรงแนวแม้แถวนั้นไม่มีหน่วย (BUGS ข้อ 1363) */
const Unit = ({ children }: { children?: React.ReactNode }) => <span className="an-unit">{children}</span>;

/** แถบเลื่อนที่บอกค่าเป็นคำ */
export function AnSay({
  value,
  max,
  say,
  onChange,
  ...rest
}: Common & { value: number; max: number; say: (v: number) => string; onChange: (v: number) => void }) {
  const [shown, setLive] = useLive(value, onChange);
  return (
    <AnFld {...rest} side={<small className="an-cap">{say(shown)}</small>}>
      <span className="picf-range">
        <Range value={shown} min={0} max={max} label={rest.label} format={say} onChange={setLive} />
      </span>
      {/* ที่ของช่องตัวเลข เส้นจึงยาวเท่าแถวอื่น */}
      <span className="an-num" aria-hidden="true" />
    </AnFld>
  );
}
