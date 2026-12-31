/* ฉากบนเส้นเวลาของหน้าดูหนัง (BUGS ข้อ 1112 · แผน encode ชั้น 2.1)
   SceneLane แถบบาง ๆ เหนือเส้น บอกฉากที่จำไว้ทุกฉากของเรื่อง ซ้อนเวลากันแยกเป็นสองแนว ชี้แล้วบอกชื่อกับความยาว กดแล้วไปต้นฉาก
   SceneEdge ธงของจุดที่ตั้งไว้จุดเดียว กับแถบสีที่ไหลตามภาพจนกว่าจะตั้งอีกจุด
   อยู่นอกตัวเส้น คนละแนวกับขีดจุดเปลี่ยนฉาก บท และหัวใจ */
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { thumbUrl, type SavedScene } from "../../lib/api";
import { barsOf, type Bar } from "../../lib/scene/bars";
import type { Framerate } from "../../lib/vidFrames";
import { lengthText, spanText, type Edge } from "./sceneMarkCalc";

/** ฉากบนเส้นเวลา มิลลิวินาทีนับจากเฟรมแรก */
type Placed = { id: string; from: number; to: number; name: string; cover: string | null };

const barAt = ({ left, width }: Bar): React.CSSProperties => ({ marginLeft: left, width });
/** กึ่งกลางกล่อง สไตล์กันไม่ให้เลยปลายเส้น (watch/scene.css) */
const tipAt = ({ left, width }: Bar) => ({ "--x": `${left + width / 2}px` }) as React.CSSProperties;
const share = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** startMs เวลาบนเส้นของวินาทีที่ศูนย์ในไฟล์ · วาดใหม่เฉพาะตอนรายการฉากหรือความกว้างเปลี่ยน ไม่วาดตามเวลาที่หนังเล่น ฉากหลายร้อยจึงไม่หน่วง */
export const SceneLane = memo(function SceneLane({
  scenes,
  startMs,
  durMs,
  onGo,
}: {
  scenes: SavedScene[];
  startMs: number;
  durMs: number;
  onGo: (from: number, to: number) => void;
}) {
  const lane = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = lane.current;
    if (!el) return;
    const fit = () => setWidth(el.getBoundingClientRect().width);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const placed = useMemo(
    () =>
      scenes.map((s): Placed => {
        const at = (sec: number) => Math.round(sec * 1000 + startMs);
        return { id: s.id, from: at(s.from), to: at(s.to), name: s.name, cover: thumbUrl(s.cover?.path ?? null) };
      }),
    [scenes, startMs],
  );
  const bars = useMemo(() => barsOf(placed, durMs, width), [placed, durMs, width]);
  const byId = useMemo(() => new Map(placed.map((s) => [s.id, s])), [placed]);
  const idAt = (e: React.MouseEvent) =>
    (e.target as Element).closest<HTMLElement>("[data-ws-bar]")?.dataset.wsBar ?? null;
  const bar = bars.find((b) => b.id === over),
    scene = over ? byId.get(over) : undefined;
  return (
    <div
      ref={lane}
      className="wsc-lanes"
      onMouseOver={(e) => setOver(idAt(e))}
      onMouseLeave={() => setOver(null)}
      onClick={(e) => {
        const to = byId.get(idAt(e) ?? "");
        if (to) onGo(to.from, to.to);
      }}
      data-wtlown
    >
      {bars.map((b) => (
        <button
          key={b.id}
          type="button"
          className="wsc-bar"
          style={barAt(b)}
          tabIndex={-1}
          aria-label={`ไปฉาก ${nameOf(byId.get(b.id))}`}
          data-ws-bar={b.id}
          data-lane={b.lane}
        />
      ))}
      {scene && bar && <SceneTip scene={scene} bar={bar} />}
    </div>
  );
});

const nameOf = (s: Placed | undefined) => (s ? s.name || spanText(s.from, s.to) : "");

function SceneTip({ scene, bar }: { scene: Placed; bar: Bar }) {
  return (
    <div className="wsc-tip" style={tipAt(bar)} data-ws-tip data-overmpv>
      {scene.cover && <img src={scene.cover} alt="" />}
      <b>{nameOf(scene)}</b>
      <span>
        {scene.name && `${spanText(scene.from, scene.to)} `}ยาว {lengthText(scene.to - scene.from)}
      </span>
    </div>
  );
}

/** จุดเริ่มอยู่ต้นเฟรม จุดจบอยู่ท้ายเฟรม */
export function SceneEdge({ edge, fr, posMs, durMs }: { edge: Edge; fr: Framerate; posMs: number; durMs: number }) {
  const at = fr.timeAt(edge.side === "a" ? edge.n : edge.n + 1),
    flow = { left: share(Math.min(at, posMs), durMs), width: share(Math.abs(at - posMs), durMs) },
    flag = { left: share(at, durMs) };
  return (
    <>
      <i className="wsc-flow" style={flow} />
      <i className={`wsc-flag ${edge.side}`} style={flag} data-ws-flag={edge.side} />
    </>
  );
}
