/* การ์ดตัวเลขบนหัวหน้าบรรทัดโค้ด (แยกจาก SetLines.tsx ตอนเพิ่มการ์ด BUGS ข้อ 723.3)
   จอเล็กสามใบเดิม จอใหญ่การ์ดใหญ่ขึ้นและมีอีกสี่ใบ ตัวโปรแกรมจริง วันนี้ 7 วันล่าสุด กับจำนวน commit · เลือกด้วย @container ใน line-stats.css
   จำนวนบรรทัดนับตามส่วนที่เลือกนับ ยกเว้นตัวโปรแกรมจริงที่คงที่
   กดการ์ดแล้วกราฟกรองตาม กดซ้ำเลิกกรอง การ์ดแรกกลับเป็นภาพรวม (BUGS ข้อ 723.9) */
import type { ReactNode } from "react";
import InfoTip from "../../../components/InfoTip";
import { fillTip } from "../../../lib/tips";
import CountUp from "./CountUp";
import { shownVer, type LineStats } from "./lineData";
import { delta, filesOf, fmt, gainSince, kindsOf, signed, thDate, totalOf, type Filter, type Row } from "./lineCalc";
import { appIds } from "./lineMarks";
import { APP_TIP } from "./lineTips";

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** ชื่อการ์ดของวันล่าสุดที่มีงาน */
export const dayLabel = (d: string) => (d === isoDay(new Date()) ? "วันนี้" : `วันที่ ${thDate(d)}`);
const DAY_MS = 86_400_000;

/** ช่วงเวลาที่การ์ดพากราฟไปดู ใช้ค่าเดียวกับปุ่มช่วงเวลาในแผงกรอง */
export type TileSpan = "since" | "last" | "today" | "7d";
type Props = {
  st: LineStats;
  cur: Row;
  lastV?: Row;
  prevV?: Row;
  filter: Filter;
  on: boolean;
  /** วันล่าสุดที่มีงาน */ lastDay: string;
  /** วันแรกของ 7 วันล่าสุด */ weekDay: string;
  /** ช่วงเวลาที่กรองอยู่ */ span: string;
  isApp: boolean;
  onSpan: (s: TileSpan) => void;
  onApp: () => void;
  onReset: () => void;
};

/** การ์ดหนึ่งใบ · ปุ่มใสคลุมทั้งใบ ปุ่ม ⓘ อยู่เหนือปุ่มนั้น กดอ่านได้โดยไม่กรอง */
export function Tile({
  id,
  name,
  hint,
  picked,
  onPick,
  more,
  info,
  children,
}: {
  id: string;
  name: ReactNode;
  hint?: string;
  picked?: boolean;
  onPick?: () => void;
  more?: boolean;
  info?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={"lst-tile" + (more ? " lst-more" : "") + (picked ? " picked" : "")}
      {...{ [`data-lines-${id}`]: "" }}
    >
      <span>{name}</span>
      {children}
      {onPick && (
        <button
          type="button"
          className="lst-pick"
          onClick={onPick}
          aria-label={hint}
          aria-pressed={picked}
          title={picked ? "กดอีกครั้งเพื่อเลิกกรอง" : hint}
        />
      )}
      {info && <div className="lst-tileinfo">{info}</div>}
    </div>
  );
}

export default function LineTiles({
  st,
  cur,
  lastV,
  prevV,
  filter,
  on,
  lastDay,
  weekDay,
  span,
  isApp,
  onSpan,
  onApp,
  onReset,
}: Props) {
  const total = totalOf(cur.n, filter);
  const today = gainSince(st, lastDay, total, filter),
    week = gainSince(st, weekDay, total, filter);
  const first = st.points[0].d.slice(0, 10),
    days = Math.round((Date.parse(lastDay) - Date.parse(first)) / DAY_MS) + 1;
  // ตัวโปรแกรมไม่ตามตัวกรอง · เลขใหญ่โค้ดล้วน เลขเล็กรวมคอมเมนต์กับบรรทัดว่าง (BUGS ข้อ 723.7)
  const app = appIds(st.groups),
    live = st.groups.filter((g) => app.includes(g.id)),
    kinds = kindsOf(cur.n, app),
    every = kinds[0] + kinds[1] + kinds[2];
  const all = (v: number) => (
    <b className="lst-all">
      <CountUp on={on} v={v} show={fmt} />
    </b>
  );
  const up = (v: number) => (
    <b className={delta(v)}>
      <CountUp on={on} v={v} show={signed} />
    </b>
  );
  const time = (s: TileSpan) => ({ picked: span === s, onPick: () => onSpan(s) });
  const dayName = dayLabel(lastDay);
  return (
    <div className="lst-tiles">
      <Tile id="total" name="ตอนนี้ทั้งหมด" hint="กลับไปดูภาพรวมทั้งหมด ล้างตัวกรองกับการซูม" onPick={onReset}>
        {all(total)}
        <em>บรรทัด ใน {fmt(filesOf(cur.n, filter.groups))} ไฟล์</em>
      </Tile>
      <Tile
        id="app"
        name="ตัวโปรแกรมจริง"
        hint="ดูกราฟเฉพาะโค้ดของตัวโปรแกรม"
        more
        picked={isApp}
        onPick={onApp}
        info={<InfoTip title="ตัวโปรแกรมจริง" tip={fillTip(APP_TIP, { live: live.map((g) => g.name).join(", ") })} />}
      >
        {all(kinds[0])}
        <em>นับทุกบรรทัด {fmt(every)}</em>
      </Tile>
      {lastV && (
        <Tile
          id="since"
          name={`เพิ่มจากรุ่น ${shownVer(lastV.label)}`}
          hint={`ดูกราฟตั้งแต่รุ่น ${shownVer(lastV.label)} ถึงตอนนี้`}
          {...time("since")}
        >
          {up(total - totalOf(lastV.n, filter))}
          <em>งานที่ยังไม่ขึ้นรุ่น</em>
        </Tile>
      )}
      {lastV && prevV && (
        <Tile
          id="last"
          name={`${shownVer(lastV.label)} เพิ่มขึ้น`}
          hint={`ดูกราฟตั้งแต่รุ่น ${shownVer(prevV.label)} ถึง ${shownVer(lastV.label)} ที่ปล่อยเมื่อ ${thDate(lastV.date)}`}
          {...time("last")}
        >
          {up(totalOf(lastV.n, filter) - totalOf(prevV.n, filter))}
          <em>เทียบกับ {shownVer(prevV.label)}</em>
        </Tile>
      )}
      <Tile id="today" name={dayName} hint={`ดูกราฟเฉพาะ${dayName}`} more {...time("today")}>
        {up(today.lines)}
        <em>{today.commits ? `จาก ${fmt(today.commits)} commit` : "ยังไม่ได้ commit"}</em>
      </Tile>
      <Tile id="week" name="7 วันล่าสุด" hint="ดูกราฟเฉพาะ 7 วันล่าสุด" more {...time("7d")}>
        {up(week.lines)}
        <em>เฉลี่ยวันละ {signed(Math.round(week.lines / 7))}</em>
      </Tile>
      <Tile id="commits" name="commit ทั้งหมด" more>
        {all(st.points.length)}
        <em>
          {fmt(st.points.filter((p) => p.vm).length)} รุ่น ใน {fmt(days)} วัน
        </em>
      </Tile>
    </div>
  );
}
