/* ของที่ทุกส่วนของแถวจับคู่ปกใช้ร่วมกัน ค่าที่แถวรับ รูปของแถว ปุ่มที่พักไว้ตอนกำลังยืนยัน ภาพเล็ก
   แยกจาก RowView.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import HoverBig from "../../components/HoverBig";
import { thumbUrl, type LinkPick, type LinkRow } from "../../lib/api/index";
import { thumbOf } from "../../lib/linkJob";

export type RowProps = {
  r: LinkRow;
  coverThumb: string | null;
  busy: boolean;
  busyWhy?: string;
  cropping?: boolean;
  over: { names: string; bad: boolean } | null;
  onBoard: () => void;
  onTick: (v: boolean) => void;
  onChoose: (path: string) => void;
  onCrop: () => void;
  onChange: () => void;
  onConfirm: () => void;
  onSkip: () => void;
  onUndo: () => void;
  onUnsave: () => void;
  onResolve: (how: "use" | "app") => void;
};

/** รูปที่แถวนี้ใช้ · main รูปหลัก second ปกนอนที่มีคู่กับปกตั้ง */
export function rowPicks(r: LinkRow) {
  const main = r.tall ?? r.wide;
  const second = r.wide && r.tall && (r.wide.path !== r.tall.path || r.wide.geo) ? r.wide : null;
  return { has: !!main, main, second, saved: r.status === "saved" };
}

/** ระหว่างยืนยัน ห้ามแก้แถว ฝั่ง Rust กันอยู่แล้ว ปุ่มต้องบอกตั้งแต่บนจอ */
export function rowGuard(p: Pick<RowProps, "busy" | "busyWhy">) {
  return {
    g: (f: () => void) => () => {
      if (!p.busy) f();
    },
    dis: {
      "aria-disabled": p.busy || undefined,
      title: p.busy ? p.busyWhy || "กำลังยืนยันอยู่ รอให้เสร็จก่อน" : undefined,
    },
    ghost: "btn btn-sm " + (p.busy ? "btn-wait" : "btn-ghost"),
  };
}

export function ThumbImg({ p, wide }: { p: LinkPick | null; wide?: boolean }) {
  const src = thumbUrl(p?.cropThumb ?? thumbOf(p));
  return src ? (
    <img className={"lthumb" + (wide ? " wide" : "")} src={src} alt="" loading="lazy" draggable={false} />
  ) : (
    <span className={"lthumb none" + (wide ? " wide" : "")} />
  );
}

/** ชี้แล้วขึ้นรูปใหญ่ ปุ่มมุมรูปดูเต็มจอ · ครอปแล้วใช้สัดส่วนช่องปก ยังไม่ครอปใช้สัดส่วนรูปจริง */
export function BigOf({ p, wide, children }: { p: LinkPick | null; wide?: boolean; children: React.ReactNode }) {
  const src = thumbUrl(p?.cropThumb ?? thumbOf(p));
  if (!p || !src) return <>{children}</>;
  const ratio = p.cropThumb || !p.width || !p.height ? (wide ? 16 / 9 : 2 / 3) : p.width / p.height;
  return (
    <HoverBig src={src} ratio={ratio} view={{ path: p.path, geo: p.geo, name: p.name, folder: p.folder }}>
      {children}
    </HoverBig>
  );
}

export function Thumb({ p, wide }: { p: LinkPick | null; wide?: boolean }) {
  return (
    <BigOf p={p} wide={wide}>
      <ThumbImg p={p} wide={wide} />
    </BigOf>
  );
}
