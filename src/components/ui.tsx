/* ชิ้นส่วนเล็กที่ใช้ทั้งโปรแกรม · สีอยู่ใน styles/app.css ทั้งหมด ในแท็กเก็บแค่ตำแหน่งกับขนาด */
import { Swap } from "./icons";
import { Check as LuCheck, Plus as LuPlus, X as LuX } from "lucide-react";
import { useRef } from "react";

export { J, Phr, Phrases, chText, keepNodes, thaiKeep } from "./thaiText";

/* ---------- ปุ่มคู่ ปุ่มสาม ---------- */
/** off = ปิดเฉพาะตัวเลือกนี้ พร้อมเหตุผลตอนชี้ (10 พ.ย. 2569 ปิด CBR ของ qaac) */
type SegOpt<T extends string> = { value: T; label: React.ReactNode; aria?: string; off?: string };
export function Seg<T extends string>(p: {
  options: SegOpt<T>[];
  value: T;
  onChange: (v: T) => void;
  small?: boolean;
  /** ปิดอยู่พร้อมเหตุผล · เหตุผลขึ้นตอนชี้ (ต้นแบบ: ขนาดปกใช้ได้ตอนดูแบบภาพปก) */
  disabledReason?: string;
  label: string;
}) {
  const off = !!p.disabledReason;
  return (
    <div
      className={"seg" + (p.small ? " sm" : "") + (off ? " seg-off" : "")}
      role="group"
      aria-label={p.label}
      title={p.disabledReason}
    >
      {p.options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={(p.value === o.value ? "on" : "") + (o.off ? " off" : "")}
          aria-pressed={p.value === o.value}
          aria-disabled={off || !!o.off || undefined}
          aria-label={o.aria}
          title={o.off}
          onClick={() => {
            if (!off && !o.off) p.onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- สวิตช์ ---------- */
export function Switch(p: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={p.on}
      aria-label={p.label}
      className={"switch " + (p.on ? "on" : "off")}
      disabled={p.disabled}
      onClick={() => p.onChange(!p.on)}
    />
  );
}

/* ---------- แถบเลื่อนค่า (ซูม คุณภาพ JPG) ---------- */
/** ticks ขีดบอกขั้นใต้แถบ ตรงค่าที่ส่ง (BUGS ข้อ 203.72 "เเถบ % ขอเป็นชั้นๆ") */
export function Range(p: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
  format?: (v: number) => string;
  ticks?: number[];
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const step = p.step ?? 1;
  const pct = ((p.value - p.min) / (p.max - p.min)) * 100;
  const set = (v: number) => {
    if (!p.disabled) p.onChange(Math.min(p.max, Math.max(p.min, Math.round(v / step) * step)));
  };
  const fromX = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    set(p.min + ((x - r.left) / r.width) * (p.max - p.min));
  };
  return (
    <div
      ref={ref}
      className={"range" + (p.disabled ? " off" : "")}
      role="slider"
      tabIndex={p.disabled ? -1 : 0}
      aria-disabled={p.disabled || undefined}
      aria-label={p.label}
      aria-valuemin={p.min}
      aria-valuemax={p.max}
      aria-valuenow={p.value}
      aria-valuetext={p.format ? p.format(p.value) : String(p.value)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        fromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons & 1) fromX(e.clientX);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          set(p.value + step);
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          set(p.value - step);
        }
        if (e.key === "Home") {
          e.preventDefault();
          set(p.min);
        }
        if (e.key === "End") {
          e.preventDefault();
          set(p.max);
        }
      }}
    >
      {p.ticks?.map((t) => (
        <span key={t} className="rtick" style={{ left: `${((t - p.min) / (p.max - p.min)) * 100}%` }} data-rtick={t} />
      ))}
      <i style={{ width: `${pct}%` }} />
      <b style={{ left: `${pct}%` }} />
    </div>
  );
}

/* ---------- โครงจาง ---------- */
export function Skel(p: { w: number | string; h: number; r?: number; style?: React.CSSProperties }) {
  return (
    <div className="skel" aria-hidden="true" style={{ width: p.w, height: p.h, borderRadius: p.r ?? 6, ...p.style }} />
  );
}

/* ---------- ไอคอนเส้นในการ์ดสถานะของแผงรายละเอียด (ต้นแบบบรรทัด 400 418 421 424) ----------
   done = เครื่องหมายถูกเปล่า ใช้กับการ์ดบอกว่าทำสำเร็จ (ต้นแบบเปลี่ยนชื่อสำเร็จ บรรทัด 452) · ok = โล่ ใช้กับไฟล์สมบูรณ์ */
/** ป้ายกำลังโหลดลอยกลางจอ อยู่เหนือหน้าต่างทุกชั้น ไม่ดันเนื้อหา · งานรอทุกอย่างที่ไม่มีแถบความคืบหน้าใช้ตัวนี้ */
export function LoadPill({ text }: { text: string }) {
  return (
    <div className="loadpill" role="status" aria-live="polite" data-load-pill>
      <span className="spinner" aria-hidden="true" />
      {text}
    </div>
  );
}

export function CardIcon({ kind }: { kind: "ok" | "bad" | "warn" | "info" | "done" }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "ok" && (
        <>
          <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
          <path d="M8.5 12l2.5 2.5 4.5-5" />
        </>
      )}
      {kind === "bad" && (
        <>
          <path d="M12 3l9.5 17h-19z" />
          <path d="M12 10v4.5M12 17.5h.01" />
        </>
      )}
      {kind === "warn" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v6M12 16.5h.01" />
        </>
      )}
      {kind === "info" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.5h.01" />
        </>
      )}
      {kind === "done" && <path d="M5 12.5l4.5 4.5L19 7.5" />}
    </svg>
  );
}

/* ---------- จุดสีบอกสภาพไฟล์หน้าชื่อบนชั้นวาง (ต้นแบบบรรทัด 86–87 · 269–270) ---------- */
export function Badge({ kind, title }: { kind: "ok" | "bad" | "warn" | "info"; title: string }) {
  return (
    <span className={"badge b-" + kind} title={title} aria-label={title} role="img">
      {kind === "ok" && (
        <Swap
          L={LuCheck}
          c={
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          }
        />
      )}
      {kind === "bad" && (
        <Swap
          L={LuX}
          c={
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
              <path d="M7 7l10 10M17 7L7 17" />
            </svg>
          }
        />
      )}
      {kind === "warn" && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="#7a5410">
          <rect x="10" y="3.5" width="4" height="11" rx="2" />
          <circle cx="12" cy="19" r="2.3" />
        </svg>
      )}
      {kind === "info" && (
        <Swap
          L={LuPlus}
          c={
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
              <path d="M12 6v12M6 12h12" />
            </svg>
          }
        />
      )}
    </span>
  );
}

/* ---------- ไอคอนในการ์ดสถานะ (ต้นแบบใช้วงกลมสีทึบกับเครื่องหมายสีขาว) ---------- */
export function StatIcon({ kind }: { kind: "ok" | "bad" | "warn" | "info" }) {
  const fill = { ok: "var(--ok)", bad: "var(--bad)", warn: "var(--warn)", info: "var(--info)" }[kind];
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill={fill} />
      {kind === "ok" && (
        <path
          d="M7 12.5l3.2 3.2L17 9"
          fill="none"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === "bad" && <path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />}
      {kind === "warn" && <path d="M12 6.5v7M12 17.2v.3" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />}
      {kind === "info" && <path d="M12 7v10M7 12h10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />}
    </svg>
  );
}

/* ---------- ข้อความไทยตัดบรรทัดตรงเว้นวรรค ----------
   ภาษาไทยเว้นวรรคระหว่างวลี แต่เบราว์เซอร์ตัดกลางวลีได้ตามพจนานุกรม (ขาด|ท้าย · คุณภาพเท่า|เดิม)
   ยิ่งเปิด text-wrap: balance ยิ่งตัดกลางวลีบ่อย · word-break: keep-all ไม่มีผลกับภาษาไทยใน WebView2 (ลองแล้ว)
   ทางแก้ แต่ละวลีเป็นกล่อง .phr (inline-block กว้างไม่เกินช่อง) บรรทัดจึงขึ้นใหม่เฉพาะตรงเว้นวรรค
   วลีที่ยาวกว่าช่องเองค่อยตัดในวลีตามพจนานุกรม · ไม้ยมก ๆ ติดกับวลีหน้าเสมอ ห้ามขึ้นต้นบรรทัด
   head = ของที่นำหน้าวลีแรก (จุดสีบนชั้น) ไม่ให้ค้างอยู่บรรทัดเดียวโดด ๆ · tail = ของที่ต่อท้ายวลีสุดท้าย (นามสกุลไฟล์) */
/** ลูกศรหัวตาราง · เรียงอยู่บอกทิศจริง · คอลัมน์ที่กดเรียงได้แต่ยังไม่ได้เรียง ขึ้นลูกศรคู่จาง ๆ ให้รู้ว่ากดได้ */
export const SortArrow = ({ dir }: { dir: 1 | -1 | 0 }) => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    aria-hidden="true"
    style={{ marginLeft: 4, flex: "none", opacity: dir ? 1 : 0.4 }}
  >
    <path d={dir === 1 ? "M6 15l6-6 6 6" : dir === -1 ? "M6 9l6 6 6-6" : "M8 10l4-4 4 4M8 14l4 4 4-4"} />
  </svg>
);
/** ข้อความบนปุ่มที่เปลี่ยนตามสถานะ กันที่ไว้เท่าข้อความยาวสุดใน all ปุ่มไม่หดขยาย */
export const Keep = ({ all, icon, children }: { all: string[]; icon?: React.ReactNode; children: React.ReactNode }) => (
  <span className="tfix keep">
    {all.map((x) => (
      <i key={x} aria-hidden="true">
        {icon}
        {x}
      </i>
    ))}
    <span>
      {icon}
      {children}
    </span>
  </span>
);
/** เวลาบนปุ่ม กันที่ไว้เท่าเวลายาวสุดของไฟล์ ปุ่มไม่หดขยายตามตัวเลข · longest คือเวลายาวสุด ไม่ส่งใช้แบบ ชม:นาที:วินาที */
export const FixedTime = ({ t, longest = "0:00:00" }: { t: string; longest?: string }) => {
  const ghost = (longest.length >= t.length ? longest : t).replace(/\d/g, "0");
  return (
    <span className="tfix">
      <i aria-hidden="true">{ghost}</i>
      <span>{t}</span>
    </span>
  );
};

/** กดช่องลากไฟล์แล้วเปิดกล่องเลือกไฟล์ · กดปุ่มที่อยู่ในช่องไม่ทำซ้ำ (พี่กันสั่ง 9 พ.ย. 2569 "เรานึกว่าพอกดตรงนี้ มันจะเด้องให้อัปเลย") */
export const dropClick = (fn: () => void) => (e: React.MouseEvent) => {
  if ((e.target as HTMLElement).closest("button, a, input")) return;
  fn();
};
