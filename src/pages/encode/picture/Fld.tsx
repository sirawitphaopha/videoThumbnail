/* หนึ่งช่องในหน้าต่างปรับภาพ ไอคอนกับชื่อทางซ้าย ตัวควบคุมทางขวา (BUGS ข้อ 1074)
   ช่องที่ยังใช้ไม่ได้ไม่ซ่อน อยู่ที่เดิมแบบจางและบอกเหตุผลตอนชี้ แถวข้างล่างจึงไม่กระโดด */
import Dropdown from "../../../components/Dropdown";
import type { DdOption } from "../../../components/dropdown/types";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Phr, Range, Switch } from "../../../components/ui";
import type { Tip } from "../../../lib/codecAdv";
import NumBox from "../NumBox";
import { markOf } from "./picMarks";

type Common = {
  /** ชื่อช่องเดียวกับในงานที่ส่งไป Rust */
  f: string;
  icon: React.ReactNode;
  label: string;
  tip?: Tip;
  /** เหตุผลที่ยังใช้ช่องนี้ไม่ได้ */
  off?: string | false;
  /** คำเต็มตอนชี้ ใช้กับชื่อไฟล์ที่ยาวเกินช่อง */
  full?: string;
};
type Props = Common & {
  /** เหตุผลติดช่องเมื่อค่าที่ใส่ใช้ไม่ได้ */
  why?: string | false;
  /** ปุ่มท้ายเหตุผล */
  fix?: React.ReactNode;
  children: React.ReactNode;
};

export default function Fld({ f, icon, label, tip, off, full, why, fix, children }: Props) {
  return (
    <div className={"picf" + (off ? " off" : "")} title={off || full}>
      <span className="enc-qlabel">
        {icon}
        {label}
        {tip && <InfoTip title={label} tip={tip} />}
      </span>
      <span className="picf-ctl" data-pic-f={f} inert={!!off}>
        {children}
      </span>
      {why && (
        <p className="picf-why" role="alert" data-pic-why={f}>
          <CardIcon kind="bad" />
          <span>
            <Phr>{why}</Phr>
          </span>
          {fix}
        </p>
      )}
    </div>
  );
}

type PickProps<T extends string> = Common & {
  value: T;
  options: DdOption<T>[];
  onChange: (v: T) => void;
  display?: (o: DdOption<T> | undefined) => string;
};
export function PickFld<T extends string>({ value, options, onChange, display, ...rest }: PickProps<T>) {
  return (
    <Fld {...rest}>
      <Dropdown
        stretch
        portal
        label={rest.label}
        value={value}
        options={options}
        icon={markOf(options, value) ?? rest.icon}
        display={display}
        onChange={onChange}
      />
    </Fld>
  );
}

type NumProps = Common & {
  value: number;
  min: number;
  max: number;
  unit?: string;
  digits?: number;
  why?: string | false;
  fix?: React.ReactNode;
  onChange: (v: number) => void;
};
export function NumFld({ value, min, max, unit, digits, onChange, ...rest }: NumProps) {
  return (
    <Fld {...rest}>
      <NumBox
        value={value}
        min={min}
        max={max}
        digits={digits}
        unit={unit}
        label={rest.label}
        step={digits ? 0.5 : 1}
        onCommit={onChange}
        mark="data-pic-in"
      />
    </Fld>
  );
}

/** แถบเลื่อนคู่ช่องพิมพ์ ลากคร่าว ๆ แล้วพิมพ์ให้ตรง · ค่าที่ติดลบได้มีขีดบอกศูนย์กลางแถบ ไม่ระบายสีครึ่งแถบให้เข้าใจผิดว่าเปิดอยู่ */
export function SlideFld({ value, min, max, unit, onChange, ...rest }: NumProps) {
  return (
    <Fld {...rest}>
      <span className={"picf-range" + (min < 0 ? " mid" : "")}>
        <Range
          value={value}
          min={min}
          max={max}
          label={rest.label}
          ticks={min < 0 ? [0] : undefined}
          onChange={onChange}
        />
      </span>
      <NumBox
        value={value}
        min={min}
        max={max}
        unit={unit}
        label={rest.label}
        step={1}
        onCommit={onChange}
        mark="data-pic-in"
      />
    </Fld>
  );
}

/** แถบเลื่อนของค่า 0 ถึง 1 บอกเป็นคำหรือร้อยละแทนทศนิยม */
export function PartFld({
  value,
  say,
  onChange,
  ...rest
}: Common & { value: number; say: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <Fld {...rest}>
      <span className="picf-range">
        <Range
          value={value}
          min={0}
          max={1}
          step={0.05}
          label={rest.label}
          format={say}
          onChange={(v) => onChange(+v.toFixed(2))}
        />
      </span>
      <span className="picf-say">{say(value)}</span>
    </Fld>
  );
}

export function FlagFld({ on, onChange, ...rest }: Common & { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Fld {...rest}>
      <Switch on={on} label={rest.label} onChange={onChange} />
    </Fld>
  );
}
