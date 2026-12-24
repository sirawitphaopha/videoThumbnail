/* การ์ดตัวเลขแปดใบบนหน้าไฟล์ เห็นครบทุกขนาดจอ เด้งตอนชี้แบบการ์ดหน้าบรรทัด (BUGS ข้อ 1178 พี่กันสั่ง "การ์ดเรายังต้องการอยู่")
   สามใบแรกเลือกชุดไฟล์ สองใบถัดมาเลือกค่าที่กราฟวาด สามใบท้ายเลือกช่วงเวลา · กดซ้ำเลิก */
import type { ReactNode } from "react";
import InfoTip from "../../../../components/InfoTip";
import { tip } from "../../../../lib/tips";
import CountUp from "../CountUp";
import { dayLabel, type TileSpan } from "../LineTiles";
import { delta, fmt, signed, thDate } from "../lineCalc";
import { shownVer, type LineStats } from "../lineData";
import type { LineSpan } from "../useLineSpan";
import { MB, fmtSize, picked, sumAt, valueOf, type FileStats, type Preset } from "./fileCalc";
import type { FileFilterState } from "./useFileFilter";

type Props = { st: LineStats; fs: FileStats; ff: FileFilterState; s: LineSpan; on: boolean; onReset: () => void };
type CellProps = {
  id: string;
  name: string;
  hint: string;
  picked: boolean;
  onPick: () => void;
  info?: ReactNode;
  /** บรรทัดเล็กใต้ตัวเลข ขึ้นเฉพาะจอกว้าง */ note: string;
  tone?: string;
  children: ReactNode;
};

/** ปุ่มใสคลุมทั้งช่อง ปุ่ม ⓘ อยู่เหนือปุ่มนั้น กดอ่านได้โดยไม่กรอง */
function Cell({ id, name, hint, picked, onPick, info, note, tone = "", children }: CellProps) {
  return (
    <div className={"fst-cell" + (picked ? " picked" : "")} data-files-cell={id}>
      <span>
        {name}
        {info}
      </span>
      <b className={tone}>{children}</b>
      <em>{note}</em>
      <button
        type="button"
        className="lst-pick"
        onClick={onPick}
        aria-label={hint}
        aria-pressed={picked}
        title={picked ? "กดอีกครั้งเพื่อเลิก" : hint}
      />
    </div>
  );
}

/** บรรทัดต่อไฟล์สูงสุดที่เคยเป็น ใช้บอกว่าตอนนี้ลดลงจากไหน */
function peak(st: LineStats, fs: FileStats, ids: number[]) {
  let best = { v: 0, d: "" };
  st.points.forEach((p, i) => {
    const v = valueOf(sumAt(fs, i, ids), "ratio") ?? 0;
    if (v > best.v) best = { v, d: p.d };
  });
  return best;
}

export default function FileStrip({ st, fs, ff, s, on, onReset }: Props) {
  const { f } = ff;
  const now = st.points.length;
  const setOf = (preset: Preset) =>
    sumAt(fs, now, picked(fs, { ...f, preset, off: { role: [], lang: [], ext: [] } }, "files"));
  const ids = picked(fs, f, "files"),
    cur = sumAt(fs, now, ids);
  const files = (at: number) => sumAt(fs, at, ids)[0];
  /** ไฟล์ที่เพิ่มตั้งแต่วันนั้น เทียบกับ commit สุดท้ายก่อนวันนั้น */
  const since = (day: string) => {
    const i = st.points.findIndex((p) => p.d.slice(0, 10) >= day),
      from = i < 0 ? now : i;
    return { add: cur[0] - (from ? files(from - 1) : 0), commits: now - from };
  };
  const lastVer = st.points.map((p) => p.vm).lastIndexOf(1),
    ver = lastVer < 0 ? "" : shownVer(st.points[lastVer].v);
  const ratioIds = picked(fs, f, "ratio"),
    ratio = valueOf(sumAt(fs, now, ratioIds), "ratio"),
    top = peak(st, fs, ratioIds);
  const today = since(s.lastDay),
    week = since(s.weekDay),
    grown = lastVer < 0 ? 0 : cur[0] - files(lastVer);
  const code = setOf("code"),
    live = setOf("live"),
    every = setOf("all");
  const num = (v: number, show = fmt) => <CountUp on={on} v={v} show={show} />;
  const preset = (p: Preset) => ({
    picked: f.preset === p,
    onPick: () => ff.setPreset(f.preset === p ? "all" : p),
  });
  const metric = (m: "size" | "ratio") => ({
    picked: f.metric === m,
    onPick: () => ff.setMetric(f.metric === m ? "files" : m),
  });
  const time = (k: TileSpan) => ({ picked: s.month === k, onPick: () => s.pickMonth(s.month === k ? "all" : k) });
  const day = dayLabel(s.lastDay);
  return (
    <div className="fst-strip">
      <Cell
        id="all"
        name="ทั้งหมด"
        hint="นับทุกไฟล์ ล้างตัวกรองกับการซูม"
        note={fmtSize(every[1])}
        info={<InfoTip title="ชุดไฟล์" tip={tip("files.PRESET_TIP")} />}
        picked={f.preset === "all"}
        onPick={onReset}
      >
        {num(every[0])}
      </Cell>
      <Cell id="code" name="เฉพาะ Code" hint="นับเฉพาะไฟล์โค้ด" note={`${fmt(code[2])} บรรทัด`} {...preset("code")}>
        {num(code[0])}
      </Cell>
      <Cell id="live" name="ใช้งานจริง" hint="นับเฉพาะไฟล์ที่ติดไปกับโปรแกรม" note={fmtSize(live[1])} {...preset("live")}>
        {num(live[0])}
      </Cell>
      <Cell
        id="size"
        name="ขนาด"
        hint="ดูกราฟขนาดไฟล์"
        note={`เฉลี่ยไฟล์ละ ${fmtSize(cur[0] ? cur[1] / cur[0] : 0)}`}
        info={<InfoTip title="ขนาดรวม" tip={tip("files.SIZE_TIP")} />}
        {...metric("size")}
      >
        {num(Math.round(cur[1] / MB), (n) => `${fmt(n)} MB`)}
      </Cell>
      <Cell
        id="ratio"
        name="บรรทัด/ไฟล์"
        hint="ดูกราฟบรรทัดเฉลี่ยต่อไฟล์ เห็นก่อนกับหลังแบ่งไฟล์"
        note={top.d ? `เคยถึง ${fmt(Math.round(top.v))} เมื่อ ${thDate(top.d)}` : "ไม่มีไฟล์โค้ด"}
        info={<InfoTip title="บรรทัดต่อไฟล์" tip={tip("files.RATIO_TIP")} />}
        {...metric("ratio")}
      >
        {num(Math.round(ratio ?? 0))}
      </Cell>
      <Cell
        id="since"
        name={`จาก ${ver}`}
        hint={`ดูกราฟตั้งแต่รุ่น ${ver} ถึงตอนนี้`}
        note="งานที่ยังไม่ขึ้นรุ่น"
        tone={delta(grown)}
        {...time("since")}
      >
        {num(grown, signed)}
      </Cell>
      <Cell
        id="today"
        name={day}
        hint={`ดูกราฟเฉพาะ${day}`}
        note={today.commits ? `จาก ${fmt(today.commits)} commit` : "ยังไม่ได้ commit"}
        tone={delta(today.add)}
        {...time("today")}
      >
        {num(today.add, signed)}
      </Cell>
      <Cell
        id="week"
        name="7 วันล่าสุด"
        hint="ดูกราฟเฉพาะ 7 วันล่าสุด"
        note={`เฉลี่ยวันละ ${signed(Math.round(week.add / 7))}`}
        tone={delta(week.add)}
        {...time("7d")}
      >
        {num(week.add, signed)}
      </Cell>
    </div>
  );
}
