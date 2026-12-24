/* ช่องภาพหนึ่งช่องของหน้าเทียบเฟรม (แผน encode ชั้น 4.1)
   ทุกไฟล์ของเฟรมเดียวกันวางซ้อนกันไว้แล้ว สลับไฟล์แค่เปลี่ยนว่าใบไหนเห็น ตำแหน่งกับขนาดคิดจากสูตรเดียว ภาพจึงไม่กะพริบและไม่ขยับ */
import { useRef, type CSSProperties } from "react";
import { snapped, within } from "../../lib/compare/place";
import type { Box, Size } from "../../lib/encode/picture";
import { screenOf } from "../encode/picture/stageCalc";
import type { ComparePg } from "./ComparePage";
import type { Cell } from "./useShots";

/** กดแล้วลากไม่เกินเท่านี้นับว่ากด */
const CLICK_PX = 4;

export type Layer = { cell: Cell; side?: "left" | "right"; hidden?: boolean };
type PaneProps = { pg: ComparePg; box: Box; layers: Layer[]; onPick?: () => void; children: React.ReactNode };

export default function Pane({ pg, box, layers, onPick, children }: PaneProps) {
  const { shots, look } = pg,
    { room, world, zoom } = look,
    wipe = layers.some((l) => l.side),
    { onDoubleClick, ...events } = zoom.paneEvents(wipe ? "split" : "pan"),
    down = useRef({ x: 0, y: 0 }),
    { scale, of } = screenOf(world, box, zoom.view),
    /** มุมของต้นฉบับ ทุกไฟล์วัดจากจุดนี้ */
    origin = snapped(of(world), { x: room.x + box.x, y: room.y + box.y }, room.dpr),
    split = Math.round(zoom.split * box.w * room.dpr) / room.dpr;
  /** วางด้วย transform บนขนาดเต็มของภาพ ไม่ใช้ left กับ width · เบราว์เซอร์ปัดกรอบลงจุดเต็มของ CSS จอที่ขยาย 125% แล้วภาพเบลอที่ 100% */
  const placeOf = (cell: Cell): CSSProperties => {
    const shown = shots.shotOf(cell.path)?.shown,
      own: Size = shown ? { w: shown.width, h: shown.height } : world,
      // ภาพจุดต่างใหญ่เท่าภาพที่ใหญ่กว่าของคู่
      size = cell.diff ? { w: Math.max(own.w, world.w), h: Math.max(own.h, world.h) } : own,
      inset = within(size, world),
      x = origin.x + inset.x * scale,
      y = origin.y + inset.y * scale;
    return {
      width: size.w,
      height: size.h,
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
      // เส้นแบ่งในหน่วยของภาพก่อนย่อขยาย
      "--cut": `${(split - x) / scale}px`,
    } as CSSProperties;
  };
  return (
    <div className="cmp-pane" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      <div
        className={"cmp-view" + (look.raw ? " raw" : "") + (onPick ? " pick" : "")}
        {...events}
        // กดสลับไฟล์รัว ๆ ต้องไม่กลายเป็นดับเบิลคลิกแล้วซูมกลับพอดีจอ
        onDoubleClick={onPick ? undefined : onDoubleClick}
        onPointerDown={(e) => {
          if (e.button) return;
          down.current = { x: e.clientX, y: e.clientY };
          events.onPointerDown(e);
        }}
        onClick={(e) => {
          if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) < CLICK_PX) onPick?.();
        }}
        data-cmp-view
      >
        {layers.map(({ cell, side, hidden }) => {
          const pic = shots.picOf(cell);
          return pic?.state === "ready" ? (
            <img
              key={cell.path}
              className={"cmp-img" + (side ? ` ${side}` : "") + (hidden ? " away" : "")}
              style={placeOf(cell)}
              src={pic.url}
              alt=""
              draggable={false}
              decoding="sync"
              // โฟลเดอร์ชั่วคราวเต็มแล้วภาพเก่าถูกลบ ขอใหม่
              onError={() => shots.again(cell)}
              data-cmp-img={hidden ? undefined : cell.path}
            />
          ) : null;
        })}
        {wipe && (
          <span className="icmp-split" style={{ left: split }} data-cmp-split>
            <i />
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
