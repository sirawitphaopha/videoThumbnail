/* แถบของหนึ่งช่องเสียง (แยกจาก parts.tsx BUGS ข้อ 1194) */
import { RUL_W } from "../draw";
import { useCanvas } from "../canvas";
import { LevelMeter } from "../playBar";

export type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
/** ปุ่มปิดเปิดลำโพงของช่องที่ป้ายชื่อช่อง ทำงานเหมือนกดลำโพงในผังช่องเสียง · ช่องสุดท้ายที่ยังเปิดอยู่ปิดไม่ได้ บอกเหตุผลที่ปุ่ม
 *  (BUGS ข้อ 148 พี่กันสั่ง 16 พ.ย. 2569 "อยากให้มีปุ่มปิดช่อง ที่จุดนี้ด้วย") */
type LaneTog = { onToggle?: () => void; last?: boolean };
function LaneBtn({ code, off, onToggle, last }: LaneTog & { code: string; off: boolean }) {
  if (!onToggle) return null;
  const why = !off && last ? "ต้องเปิดอย่างน้อยหนึ่งช่อง จึงปิดช่องนี้ไม่ได้" : undefined;
  return (
    <button
      type="button"
      className={"lanetog" + (why ? " wait" : "")}
      aria-pressed={!off}
      aria-disabled={why ? true : undefined}
      title={why ?? (off ? `เปิดลำโพงช่อง ${code}` : `ปิดลำโพงช่อง ${code}`)}
      aria-label={off ? `เปิดลำโพงช่อง ${code}` : `ปิดลำโพงช่อง ${code}`}
      onClick={() => {
        if (!why) onToggle();
      }}
      data-lanetog={code}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" fillOpacity=".15" />
        {off ? <path d="m16 9 5 6M21 9l-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
      </svg>
    </button>
  );
}
export function Lane({
  code,
  th: thai,
  peak,
  height,
  draw,
  deps,
  ruler,
  room,
  onToggle,
  last,
  meter,
}: {
  code: string;
  th: string;
  peak: string;
  height: number;
  draw: Draw;
  deps: unknown[];
  ruler?: Draw;
  room?: boolean;
  meter?: number;
} & LaneTog) {
  const ref = useCanvas((g, w, h) => draw(g, w, h), deps);
  return (
    <div
      className="lane"
      data-lane={code}
      style={ruler || room ? { gridTemplateColumns: `96px ${RUL_W}px 1fr` } : undefined}
    >
      <div className="lab">
        <b>
          {code}
          <LaneBtn code={code} off={false} onToggle={onToggle} last={last} />
        </b>
        <span>{thai}</span>
        <em>{peak}</em>
        {meter != null && <LevelMeter ch={meter} />}
      </div>
      {ruler ? <RulerCv height={height} draw={ruler} deps={deps} /> : room ? <span aria-hidden="true" /> : null}
      <canvas className="cv" style={{ height }} ref={ref} data-rawdraw />
    </div>
  );
}
/** ช่องที่ปิดลำโพง แถบยังอยู่ที่เดิมสูงเท่าเดิม กราฟช่องอื่นไม่ขยับ */
export function LaneOff({
  code,
  th: thai,
  peak,
  height,
  onToggle,
  meter,
}: { code: string; th: string; peak: string; height: number; meter?: number } & LaneTog) {
  return (
    <div className="lane" data-lane={code} data-off>
      <div className="lab">
        <b>
          {code}
          <LaneBtn code={code} off onToggle={onToggle} />
        </b>
        <span>{thai}</span>
        <em>{peak}</em>
        {meter != null && <LevelMeter ch={meter} frozen />}
      </div>
      <div className="laneoff" style={{ height }}>
        ปิดลำโพง
      </div>
    </div>
  );
}
function RulerCv({ height, draw, deps }: { height: number; draw: Draw; deps: unknown[] }) {
  const ref = useCanvas((g, w, h) => draw(g, w, h), deps);
  return <canvas className="vrul" style={{ height }} ref={ref} data-vrul />;
}
