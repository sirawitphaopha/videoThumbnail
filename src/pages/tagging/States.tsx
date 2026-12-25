/* หน้าติดแท็กตอนยังไม่มีแผนที่ให้ดู หาหนังไม่เจอ เปิดไม่ได้ ทำแผนที่ไม่ได้ และโครงจางระหว่างรอ (BUGS ข้อ 1229)
   แต่ละอย่างหน้าตาต่างกัน อ่านไม่ได้ต้องไม่ดูเหมือนยังไม่มีอะไร */
import { useRef, type ReactNode } from "react";
import { IcFile, IcRefresh, IcUnknown } from "../../components/icons";
import { IcLost, IcMapGrid } from "../../components/icons/scene";
import { colsOf, type CellSize, type Sec } from "../../lib/tagging/mapCalc";
import { useSize } from "../scene/useStripBox";

type FaceProps = {
  /** ป้ายให้ตัวตรวจ */
  id: string;
  icon: ReactNode;
  head: string;
  /** เหตุผลจริงจากโปรแกรม หรือที่อยู่ไฟล์ */
  code?: string;
  children: ReactNode;
  acts: ReactNode;
};
export function Face({ id, icon, head, code, children, acts }: FaceProps) {
  return (
    <div className="tg-face" data-tg-face={id}>
      <span className="sp-badge">{icon}</span>
      <h2>{head}</h2>
      <p>{children}</p>
      {code && <code title={code}>{code}</code>}
      <div className="sp-grp">{acts}</div>
    </div>
  );
}

const Again = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="btn btn-main" onClick={onClick} data-tg-again>
    <IcRefresh />
    ลองใหม่
  </button>
);
const Other = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="btn btn-ghost" onClick={onClick}>
    <IcFile size={16} />
    เลือกเรื่องอื่น
  </button>
);

export const Gone = ({ path, onOther }: { path: string; onOther: () => void }) => (
  <Face id="gone" icon={<IcLost size={34} />} head="หาไฟล์หนังไม่เจอ" code={path} acts={<Other onClick={onOther} />}>
    แท็กที่ติดไว้ยังอยู่ครบ วางไฟล์กลับที่เดิมหรือเสียบไดรฟ์ แล้วเปิดเรื่องนี้ใหม่
  </Face>
);
type FailProps = { why: string; onAgain: () => void; onOther: () => void };
export const OpenFail = ({ why, onAgain, onOther }: FailProps) => (
  <Face
    id="failed"
    icon={<IcUnknown size={34} />}
    head="เปิดแท็กของเรื่องนี้ไม่ได้"
    code={why}
    acts={
      <>
        <Again onClick={onAgain} />
        <Other onClick={onOther} />
      </>
    }
  >
    ยังไม่รู้ว่าเรื่องนี้ติดอะไรไว้บ้าง จึงยังไม่เปิดให้แก้
  </Face>
);
export const MapFail = ({ why, onAgain, onOther }: FailProps) => (
  <Face
    id="nomap"
    icon={<IcMapGrid size={34} />}
    head="ทำแผนที่ภาพของเรื่องนี้ไม่ได้"
    code={why}
    acts={
      <>
        <Again onClick={onAgain} />
        <Other onClick={onOther} />
      </>
    }
  >
    ไฟล์หนังไม่ถูกแก้ ยังดูแบบแถบยาวได้จากปุ่มมุมบนซ้าย
  </Face>
);

const CELLS = Array.from({ length: 220 }, (_, i) => i);
/** ยังไม่รู้ความยาวหนัง จึงยังไม่รู้ว่ามีกี่ช่อง · จำนวนช่องต่อแถวเท่าของจริง ภาพมาแล้วไม่กระโดด */
export function MapSkeleton({ size, sec }: { size: CellSize; sec: Sec }) {
  const box = useRef<HTMLDivElement>(null),
    { width } = useSize(box);
  return (
    <div className="tg-map" aria-label="กำลังเปิดแผนที่ภาพ" data-tg-face="loading">
      <div
        className="tg-ghost"
        ref={box}
        style={{ gridTemplateColumns: `repeat(${width ? colsOf(width, size, sec) : 8}, minmax(0, 1fr))` }}
      >
        {CELLS.map((i) => (
          <span key={i} className="skel" />
        ))}
      </div>
    </div>
  );
}

/** ไฟล์แท็กเสีย แผนที่กับจอเล่นยังใช้ได้ แก้แท็กไม่ได้ */
export const Broken = ({ why, onAgain }: { why: string; onAgain: () => void }) => (
  <div className="tg-broken" role="alert" data-tg-broken>
    <IcUnknown size={18} />
    <span>
      <b>อ่านแท็กที่ติดไว้ของเรื่องนี้ไม่ได้</b> จึงปิดการแก้ไว้ก่อน ของเดิมไม่ถูกเขียนทับ
    </span>
    <code title={why}>{why}</code>
    <button type="button" className="btn btn-ghost btn-sm" onClick={onAgain}>
      <IcRefresh />
      อ่านใหม่
    </button>
  </div>
);
