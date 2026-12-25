/* ภาพย่อทั้งไฟล์เหนือกราฟ (แยกจาก zoom.tsx BUGS ข้อ 1194) */
import type { CSSProperties } from "react";
import type { GOverview } from "../../../lib/api";
import { tfmt, Theme } from "../common";
import { sample, Src } from "../draw";
import { useCanvas } from "../canvas";
import { useOvFold } from "../../../lib/ovFold";
import { IcChevronDown } from "../../../components/icons";

/** แถบทั้งไฟล์ · กดเพื่อกระโดด */
/* แถบภาพรวมทั้งไฟล์พับเก็บได้ ทุกมุมมองใช้ค่าเดียวกัน (BUGS ข้อ 17 · พี่กัน "เราอยากให้ เจ้ากราฟนี้ มันพับเก็บได้")
   ค่าตอนเปิดโปรแกรมตั้งได้ในหน้าตั้งค่า (BUGS ข้อ 50 · useOvFold ใน lib/ovFold.ts) */
type OvProps = {
  ov: GOverview;
  th: Theme;
  t0: number;
  t1: number;
  onPick: (t: number) => void;
  left: number;
  right?: number;
  caption?: string;
};
/** ผืนวาดแถบภาพรวมแยกเป็นชิ้นของตัวเอง กางทีไรสร้างใหม่ ตัววัดขนาดติดใหม่ วาดใหม่
    (เดิมอยู่ในชิ้นเดียวกับแถบตอนพับ เปิดหน้ามาตอนพับอยู่ ตัววัดขนาดไม่ได้ติดเพราะยังไม่มีผืนวาด กางแล้วแถบว่าง ไม่มีคลื่น · พี่กันทัก 11 พ.ย. 2569 "กราฟตัวอย่างหายย") */
function OverviewCanvas({ ov, th, t0, t1, onPick }: OvProps) {
  const ref = useCanvas(
    (g, w, h) => {
      g.fillStyle = th.lane;
      g.fillRect(0, 0, w, h);
      const all: Src = { env: ov.env, cols: ov.cols, t0: 0, t1: ov.duration };
      const ds = ov.env.map((_, i) => sample(all, i, 0, ov.duration, w)),
        mid = h / 2;
      for (const [col, key] of [
        [th.peak, "mx"],
        [th.rms, "rm"],
      ] as const) {
        g.fillStyle = col;
        for (let x = 0; x < w; x++) {
          let m = 0;
          for (const d of ds) m = Math.max(m, d[key][x]);
          g.fillRect(x, mid - m * (mid - 2), 1, m * (mid - 2) * 2);
        }
      }
      if (t1 - t0 < ov.duration * 0.999) {
        const a = (t0 / ov.duration) * w,
          b = (t1 / ov.duration) * w;
        g.fillStyle = "rgba(255,250,252,.72)";
        g.fillRect(0, 0, a, h);
        g.fillRect(b, 0, w - b, h);
        g.strokeStyle = "#d9719a";
        g.lineWidth = 2;
        g.strokeRect(a + 1, 1, Math.max(4, b - a - 2), h - 2);
      }
    },
    [ov, th, t0, t1],
  );
  return (
    <div
      className="ovw"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onPick(((e.clientX - r.left) / r.width) * ov.duration);
      }}
      title="กดเพื่อไปช่วงนั้น"
      data-ovw
    >
      <canvas ref={ref} />
    </div>
  );
}
export function Overview(p: OvProps) {
  const { ov, left, right = 0 } = p;
  const [fold, setFold] = useOvFold();
  // ปุ่มพับกางอยู่นอกแถบ ในช่องว่างข้างแถบ ไม่ทับคลื่น (พี่กันทัก "บัง" ตอนปุ่มอยู่มุมซ้ายบนในแถบ · ชี้ช่องว่างขวา "ตรงนี้ก็ว่าง")
  // หน้ากราฟหลักมีช่องว่างขวาเหนือแท่งซูมแนวตั้ง วางกลางช่องนั้น · หน้าเทียบสองไฟล์ไม่มีช่องขวา วางในช่องว่างซ้าย · ที่เดียวกันทั้งตอนพับและตอนกาง
  // ลูกศรกว้าง 24 วางกลางแถบซูมแนวตั้งกว้าง 30 ที่ชิดขวาสุดของช่องขวา (ข้อ 87 ตรงแนวปุ่ม ⓘ)
  const togPos: CSSProperties = right >= 24 ? { right: -(right - 3) } : { left: -30 };
  // พับแล้วเหลือเส้นเดียวหนา 10 จุด ไม่มีตัวหนังสือ กดตรงเส้นก็กาง (พี่กันสั่ง "เอาเส้นเดียว หนา 10" · BUGS ข้อ 17)
  if (fold)
    return (
      <div
        className="ovfold"
        style={{ marginLeft: left, marginRight: right }}
        onClick={() => setFold(false)}
        title={`กดเพื่อแสดงภาพรวมทั้งไฟล์ ${tfmt(ov.duration)}`}
        data-ovfold
      >
        {p.t1 - p.t0 < ov.duration * 0.999 && (
          <i
            className="ovfoldwin"
            style={{
              background: "#d9719a",
              left: `${(p.t0 / ov.duration) * 100}%`,
              width: `max(6px, ${((p.t1 - p.t0) / ov.duration) * 100}%)`,
            }}
            title={`ช่วงที่ดูอยู่ ${tfmt(p.t0)} ถึง ${tfmt(p.t1)}`}
            data-ovfoldwin
          />
        )}
        {left >= 90 && (
          <span className="ovfoldtxt" style={{ width: left - 12 }}>
            แสดงภาพรวมทั้งไฟล์ {tfmt(ov.duration)}
          </span>
        )}
        <button
          type="button"
          className="ovtog out"
          style={togPos}
          aria-expanded={false}
          aria-label="แสดงภาพรวมทั้งไฟล์"
          title="แสดงภาพรวมทั้งไฟล์"
          onClick={(e) => {
            e.stopPropagation();
            setFold(false);
          }}
          data-ovtoggle
        >
          <IcChevronDown size={14} stroke="currentColor" />
        </button>
      </div>
    );
  return (
    <>
      <div className="ovwrap" style={{ marginLeft: left, marginRight: right }}>
        <OverviewCanvas {...p} />
        {/* ปุ่มพับฝั่งซ้ายอีกปุ่ม อยู่ช่องว่างซ้ายตรงกับข้อความตอนพับ (พี่กันสั่ง "ขอปุ่มยุบฝั่งนี้ด้วย") */}
        {left >= 90 && (
          <button
            type="button"
            className="ovtog ovleft"
            style={{ maxWidth: left - 12 }}
            aria-expanded={true}
            title="พับแถบภาพรวมทั้งไฟล์ กราฟได้ที่สูงเพิ่ม"
            onClick={() => setFold(true)}
            data-ovtoggle-left
          >
            พับภาพรวม
            <IcChevronDown size={14} stroke="currentColor" />
          </button>
        )}
        <button
          type="button"
          className="ovtog out up"
          style={togPos}
          aria-expanded={true}
          aria-label="พับแถบภาพรวมทั้งไฟล์"
          title="พับแถบภาพรวมทั้งไฟล์ กราฟได้ที่สูงเพิ่ม"
          onClick={() => setFold(true)}
          data-ovtoggle
        >
          <IcChevronDown size={14} stroke="currentColor" />
        </button>
      </div>
      <div className="ovrul" style={{ marginLeft: left, marginRight: right }}>
        <span>0:00</span>
        <span style={{ left: "50%" }}>
          {p.caption ?? `ทั้งไฟล์ ${tfmt(ov.duration)}`}
          {ov.readTo < ov.duration - 1 ? ` อ่านได้ถึง ${tfmt(ov.readTo)}` : ""}
        </span>
        <span style={{ left: "100%" }}>{tfmt(ov.duration)}</span>
      </div>
    </>
  );
}
