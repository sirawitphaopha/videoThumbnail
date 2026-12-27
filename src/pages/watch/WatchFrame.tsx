/* กรอบภาพของหน้าดูหนัง แยกจาก WatchPage.tsx (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   หน้าต่างลูกของ mpv วางทับกล่อง data-wbox · คลิกหยุดหรือเล่น ดับเบิลคลิกเต็มจอ หมุนล้อปรับเสียง · ข้อความตอนเปิดหนังไม่ได้ */
import { useRef, type ReactNode, type RefObject } from "react";
import { thumbUrl } from "../../lib/api";
import { brokenText } from "../../lib/status";
import { useVolumeWheel } from "../../lib/useVolumeWheel";
import { setVolume, watchRetry } from "../../lib/watchJob";
import type { WatchCtx } from "./useWatch";

/** ของที่กางค้างอยู่ เมนูคลิกขวา ดรอปดาวน์ กล่อง ⓘ · มีอยู่ตอนกดเมาส์ลงบนภาพหนัง คลิกนั้นไม่หยุดหนัง (BUGS ข้อ 177.7)
    นับเฉพาะของที่แสดงบนจอ ตัวอย่างเมนูในหน้าตั้งค่าใช้คลาส mm ฝังในหน้าตลอดแม้ซ่อน เดิมคลิกซ้ายบนภาพจึงไม่หยุดหนังเลย (BUGS ข้อ 285 พี่กันถาม "ทำไมเรากดคลิกซ้ายที่หนัง เเล้วมันไม่หยุดให้นะ") */
const POPS = ".mm, .menu, [role=menu], [role=listbox], .infotip";
const popOpen = () => [...document.querySelectorAll(POPS)].some((el) => el.getClientRects().length > 0);

export default function WatchFrame({
  pg,
  frame,
  bind,
  fit,
  menuOpen,
  onMenu,
  onFull,
  children,
}: {
  pg: WatchCtx;
  frame: RefObject<HTMLDivElement | null>;
  /** วางที่ ref ของกรอบ ให้ตัววัดขนาดตามกรอบที่อยู่บนหน้าจริง (useFrameFit) */
  bind: (node: HTMLDivElement | null) => void;
  fit: { width: number; height: number };
  menuOpen: boolean;
  onMenu: (e: React.MouseEvent) => void;
  onFull: () => void;
  /** แผงที่ทับภาพหนัง */
  children?: ReactNode;
}) {
  const { w } = pg,
    fileError = pg.movieRec?.error,
    img = w.still ? thumbUrl(w.still) : pg.simImg;
  // หมุนล้อบนจอหนังปรับเสียงแบบ MPC-HC (BUGS ข้อ 1249.1 "เราต้องการมันเปลี่ยนตอนเอาเมาส์ชี้จอด้วย")
  useVolumeWheel(w.volume, 150, setVolume, !w.movie, frame);
  /** ตอนกดเมาส์ลงบนภาพหนัง มีเมนูคลิกขวาหรือของที่กางค้างอยู่ไหม (BUGS ข้อ 177.7) */
  const popAtDown = useRef(false);
  // คลิกซ้ายที่ภาพหนังหยุดหรือเล่นสลับกัน ปุ่มหรือของที่กดได้ในกรอบไม่นับ (BUGS ข้อ 175.50 "เอาเมาส์คลิกที่จอก็คือการหยุดเเละเล่น")
  const click = (e: React.MouseEvent) => {
    if (e.button !== 0 || !w.movie || popAtDown.current) return;
    if ((e.target as HTMLElement).closest("button, a, input, [role=menu], [role=listbox]")) return;
    // คลิกครั้งที่สองของดับเบิลคลิก คืนสถานะเล่นหยุดที่คลิกแรกสลับไป แล้วเข้าหรือออกเต็มจอ แบบ MPC-HC (BUGS ข้อ 696)
    if (e.detail > 2) return;
    pg.toggle();
    if (e.detail === 2) onFull();
  };
  return (
    // กดเมาส์ลงตอนเมนูคลิกขวาหรือของที่กางค้างอยู่ คลิกนั้นแค่ปิดเมนู หนังเล่นต่อ เมนูปิดตัวเองตอนกดลงก่อนตัวคลิกทำงาน จึงจำไว้ตั้งแต่ตอนกดลง
    // (BUGS ข้อ 177.7 "ตั้งเงื่อนไขว่าคลิกซ้ายที่จอเเล้วหยุดจะต้องไม่มี popup คลิกขวา")
    <div
      className="wframe"
      ref={bind}
      data-vframe
      onContextMenu={onMenu}
      onMouseDownCapture={() => {
        popAtDown.current = menuOpen || popOpen();
      }}
      onClick={click}
    >
      {children}
      <div className="wbox" ref={pg.box} style={fit} data-wbox>
        {img && <img src={img} alt="" className="wstill" data-mpvstill={w.still ? "1" : undefined} />}
      </div>
      {/* เวลาของเฟรมอ่านอยู่เบื้องหลัง หนังเล่นไม่ต้องรอ ห้ามขึ้นข้อความเรื่องอ่านเฟรมในหน้านี้ทุกจุด (BUGS ข้อ 695.1 พี่กัน "ไม่เอาคำว่าอ่านเฟรมขึ้น") */}
      {w.load === "err" && !fileError && (
        <div className="wwait bad" data-werr>
          {w.err}{" "}
          <button type="button" className="btn btn-ghost btn-sm" onClick={watchRetry}>
            ลองใหม่
          </button>
        </div>
      )}
      {/* ไฟล์ที่ตัวอ่านโฟลเดอร์รู้แล้วว่าเสีย บอกทันที ไม่รอตัวเล่นลอง 10 วินาที (BUGS ข้อ 706) */}
      {fileError && pg.movieRec && !w.playing ? (
        <div className="wwait bad" data-wbroken>
          {brokenText(pg.movieRec)}
        </div>
      ) : (
        w.mpvErr && (
          <div className="wwait bad" data-wmpverr>
            เปิดหนังด้วย mpv ไม่ได้ {w.mpvErr}
          </div>
        )
      )}
    </div>
  );
}
