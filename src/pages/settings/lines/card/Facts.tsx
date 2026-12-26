/* ข้อเท็จจริงของไฟล์ฝั่งซ้ายของกล่อง ชนิด วันสร้าง วันแก้ ขนาด ป้ายใหม่ และเกร็ดท้ายกล่อง (BUGS ข้อ 1225.7) */
import type { ReactNode } from "react";
import { IbNext } from "../../../../components/icons";
import InfoTip from "../../../../components/InfoTip";
import { tip } from "../../../../lib/tips";
import { KINDS, kindInk, kindOf } from "../files/fileKinds";
import { fmt } from "../lineCalc";
import { darkBg } from "../lineData";
import Swatch from "../Swatch";
import type { Card, Step } from "./cardData";
import { ic } from "./cardIcons";
import { Why } from "./Sec";
import { When } from "./Steps";

/** วันนี้แบบ 2026-12-25 ตามเวลาเครื่อง */
function todayText(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-");
}

/** เรื่องเด่นของไฟล์ ใหม่คือเกิดไม่เกิน 7 วัน เกณฑ์เดียวกับป้ายในผัง ไฟล์ทั่วไปไม่มีป้าย */
export function Badge({ c }: { c: Card }) {
  const said = c.age < 7 ? "ใหม่" : c.log.at(-1)?.at.startsWith(todayText()) ? "แก้วันนี้" : "";
  return said ? (
    <span className="fc-today" data-fc-badge>
      {said}
    </span>
  ) : null;
}

/** ภาษาของไฟล์ในวงเล็บ เช่น หน้าจอ (TypeScript) ชื่อชนิดบอกภาษาอยู่แล้วอย่าง Rust ไม่ต้องซ้ำ */
function langOf(c: Card, role: string): string {
  const ext = c.name.slice(c.name.lastIndexOf(".") + 1).toLowerCase(),
    id = kindOf({ role: c.f.role, ext }, "lang"),
    name = id === "other" ? (ext === "toml" ? "TOML" : "") : (KINDS.lang.find((k) => k.id === id)?.name ?? "");
  return name && !role.includes(name) ? ` (${name})` : "";
}

/** onLog กดจำนวน commit แล้วไปหน้าเส้นทาง */
export default function Facts({ c, onLog }: { c: Card; onLog: () => void }) {
  const role = KINDS.role.find((k) => k.id === c.f.role)?.name ?? c.f.role,
    today = todayText();
  const at = (s?: Step) =>
    s ? (
      <>
        <When s={s} />
        {s.at.startsWith(today) && <span className="fc-today">วันนี้</span>}
      </>
    ) : (
      "ยังไม่ได้ commit"
    );
  const rows: [string, ReactNode][] = [
    [
      "ชนิด",
      <span key="r" className="tree-role">
        <Swatch color={kindInk("role", c.f.role, darkBg())} />
        {role}
        {langOf(c, role)}
        <InfoTip title={role} tip={tip(`files.role.${c.f.role}`)} />
      </span>,
    ],
    ["สร้าง", at(c.log[0])],
    ["แก้ล่าสุด", at(c.log.at(-1))],
    [
      "แก้มาแล้ว",
      c.log.length ? (
        <button key="n" type="button" className="fc-golog" title="ดูเส้นทางของทุก commit" onClick={onLog} data-fc-golog>
          {fmt(c.log.length)} commit
          <IbNext size={13} />
        </button>
      ) : (
        "—"
      ),
    ],
    ["ขนาด", `${c.lines ? `${fmt(c.lines)} บรรทัด ` : ""}${fmt(Math.max(1, Math.round(c.f.size / 1024)))} KB`],
  ];
  return (
    <dl className="fc-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** เกร็ดของสะสม · of จำนวนไฟล์โค้ดทั้งหมด */
export function Trivia({ c, of }: { c: Card; of: number }) {
  const rows: ["age" | "rank" | "twins", string, string][] = [
    ["age", "อายุ", c.age ? `${fmt(c.age)} วัน` : "เกิดวันนี้"],
    ["rank", "ความยาว", c.rank ? `อันดับ ${fmt(c.rank)} จาก ${fmt(of)} ไฟล์` : "—"],
    ["twins", "เกิดพร้อมกัน", c.twins.length ? `${fmt(c.twins.length)} ไฟล์ใน commit เดียวกัน` : "เกิดคนเดียว"],
  ];
  return (
    <div className="fc-trivia">
      {rows.map(([icon, k, v]) => {
        const I = ic[icon];
        return (
          <div key={k}>
            <I size={17} />
            <small>
              {k}
              <Why of={icon} />
            </small>
            <b>{v}</b>
          </div>
        );
      })}
    </div>
  );
}
