/* แถบภาพเฟรมข้างเคียงแบบหมุนต่อกัน ภาพกลางคือจุดที่เลือก ข้างละ 2 เฟรมเอียงเข้าหาภาพกลาง (BUGS ข้อ 179.19 179.21 179.23)
   พี่กันเสนอ "เอาเฟรมข้าเคียงสอสามเฟรมเอามาไว้ดีไหม เเต่เหมือนมันเอียงอยุ่ เเละใส่ลูกศรเลื่อนซ้ายขวาด้วย"
   แล้วบอก "มันไม่เห้นอนิเมชั่นเลย มันเเค่ภาพกระตุก" กับ "ภาพตัวอย่าง เราบอกว่าใหญ่กว่านี้"
   ทุกเฟรมเป็นชิ้นที่ผูกกับเลขเฟรม (key) เลื่อนช่วงแล้วชิ้นเดิมเลื่อนไปช่องใหม่จริง ภาพข้างเคียงขยายเป็นภาพกลาง ภาพกลางหดเป็นภาพข้างเคียง
   ภาพกลางของแถบวาดทับตำแหน่งภาพค้างของ RestPeek พอดี (ภาพค้างซ่อนไว้แต่ยังรับคลิกกับคลิกขวา) ภาพกลางไม่รับเมาส์
   ข้างเคียงสอดหลังขอบภาพกลาง 20% และซ้อนกันเอง 45% ใหญ่ขึ้นในที่เท่าเดิม · กดเฟรมไหนช่วงเลื่อนไปที่เฟรมนั้น · ลูกศรเลื่อนทีละ 1 เฟรม
   ภาพข้างเคียงดึงจากหนังทีละ 7 เฟรมรอบจุดที่เลือก จำไว้ 60 เฟรม ระหว่างรอใช้ภาพเล็กที่แตกไว้ (peekCache.ts) */
import { useEffect, useRef, useState } from "react";
import { vidApi, type VidTable } from "../../lib/api";
import { seekOf } from "../../lib/vidFrames";
import { framePeek } from "../watch/peekCache";
import { useOnChange } from "../../lib/useOnChange";
import { IbFrameNext, IbFramePrev } from "../../components/icons";

export const SIDE = 2;
/** สัดส่วนที่สอดหลังขอบภาพกลาง กับที่ซ้อนกันเองของภาพข้างเคียง และความกว้างหลังเอียง ใช้คิดขนาดใน RestPeek ด้วย */
export const TUCK = 0.35,
  LAP = 0.45,
  COS = 0.74;
/** โหลดค้างไว้ข้างละกี่เฟรม และเหลือไม่ถึงเท่าไหร่จึงโหลดเติม (179.29) */
const WIN = 24,
  NEAR = 12,
  CHUNK = 8;

type Cache = { movie: string; map: ReadonlyMap<number, string> };
/** เติมภาพ urls เริ่มที่เฟรม a ภาพใหม่อยู่ท้าย เกิน 200 เฟรมทิ้งภาพที่เก่าสุด */
function withFrames(map: Cache["map"], a: number, urls: string[]) {
  const out = new Map(map);
  urls.forEach((u, i) => {
    out.delete(a + i);
    out.set(a + i, u);
  });
  for (const k of out.keys()) {
    if (out.size <= 200) break;
    out.delete(k);
  }
  return out;
}

export default function RestSides(p: {
  movie: string;
  table: VidTable;
  n: number;
  count: number;
  mainW: number;
  mainH: number;
  mainImg: string | null;
  imgH: number;
  sideH: number;
  aspect: number;
  hidden?: boolean;
  onStep: (d: number) => void;
}) {
  // โหลดภาพค้างไว้ ±24 เฟรมรอบจุดที่เลือก แบบภาพขยายในตารางเฟรม (useFullCache · แผน 28.21) เลื่อนแล้วขึ้นทันที ไม่โหลดใหม่ทุกครั้ง
  // (BUGS ข้อ 179.29 "ตอนเรากดเลื่อนภาพไปมา มันโหลดตลอดเลย เราอยากห้มันโหลดค้างไว้เลย เเละโหลดรูปค้าางไว้เลย +-24")
  // เหลือภาพที่โหลดไว้ไม่ถึง 12 เฟรมข้างใดข้างหนึ่งจึงโหลดเติมให้ครบ ±24 ขอเฉพาะช่วงที่ขาดทีเดียว จำไว้ไม่เกิน 200 เฟรม
  // ภาพกลางกับข้างเคียงใช้ชุดเดียวกัน ความสูงเท่าภาพกลาง (imgH)
  const [cache, setCache] = useState<Cache>({ movie: p.movie, map: new Map() });
  useOnChange([p.movie], () => setCache({ movie: p.movie, map: new Map() }));
  const busy = useRef(false);
  /** เริ่มเติมแล้ว เติมต่อจนครบ ±24 ไม่หยุดตอนช่วง ±12 ครบ */
  const filling = useRef(false);
  /** ก้อนที่ขอเสร็จไปแล้วกี่ก้อน เสร็จแล้วดูใหม่ว่ายังขาดเฟรมไหน */
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const m = cache.map;
    const near = Array.from({ length: NEAR * 2 + 1 }, (_, i) => p.n - NEAR + i).filter((k) => k >= 0 && k < p.count);
    if (busy.current) return;
    if (!filling.current && near.every((k) => m.has(k))) return;
    filling.current = true;
    const lo = Math.max(0, p.n - WIN),
      hi = Math.min(p.count - 1, p.n + WIN);
    // ตัวถอดภาพคืนได้ครั้งละไม่เกิน 8 เฟรม (vid_frames) ขอทีละก้อน เริ่มจากเฟรมที่ขาดซึ่งใกล้จุดที่เลือกที่สุด ก้อนต่อไปตามมาเองจนครบ ±24 (BUGS ข้อ 179.32)
    let near0 = -1;
    for (let d = 0; d <= WIN && near0 < 0; d++)
      for (const k of [p.n + d, p.n - d])
        if (k >= lo && k <= hi && !m.has(k)) {
          near0 = k;
          break;
        }
    if (near0 < 0) {
      filling.current = false;
      return;
    }
    const a0 = near0 >= p.n ? near0 : Math.max(lo, near0 - (CHUNK - 1)),
      a1 = Math.min(hi, a0 + CHUNK - 1);
    const tm = setTimeout(() => {
      busy.current = true;
      const movie = p.movie;
      vidApi
        .frames(movie, seekOf(p.table, a0), a1 - a0 + 1, p.imgH)
        .then(
          (v) => {
            setCache((c) => (c.movie === movie ? { movie, map: withFrames(c.map, a0, v) } : c));
          },
          () => {},
        )
        .finally(() => {
          busy.current = false;
          setAsked((x) => x + 1);
        });
    }, 100);
    return () => clearTimeout(tm);
  }, [p.movie, p.n, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const sw = Math.round(p.sideH * p.aspect);
  const vw = sw * COS;
  // จุดกลางของแต่ละช่องห่างจากกลางที่ว่าง
  const x1 = p.mainW / 2 + vw * (0.5 - TUCK),
    step = vw * (1 - LAP);
  const slot = (d: number) => {
    const a = Math.abs(d),
      s = Math.sign(d);
    if (a === 0) return { x: 0, w: p.mainW, h: p.mainH, rot: 0, z: 6, op: 1 };
    const x = s * (x1 + step * (a - 1));
    return { x, w: sw, h: p.sideH, rot: -s * 42, z: 6 - a, op: a > SIDE ? 0 : a === 1 ? 1 : 0.88 };
  };
  const src = (k: number) => cache.map.get(k) || (k === p.n && p.mainImg) || framePeek(p.movie, k) || null;
  const ks: number[] = [];
  for (let d = -SIDE - 1; d <= SIDE + 1; d++) {
    const k = p.n + d;
    if (k >= 0 && k < p.count) ks.push(k);
  }
  return (
    <div className="rpk-sides" style={{ visibility: p.hidden ? "hidden" : undefined }} data-rpksides>
      <div className="rpk-stage">
        {ks.map((k) => {
          const d = k - p.n,
            sl = slot(d),
            u = src(k),
            off = d === 0 || Math.abs(d) > SIDE;
          return (
            <button
              key={k}
              type="button"
              className={"rpk-card" + (d === 0 ? " mid" : "")}
              tabIndex={off ? -1 : 0}
              aria-hidden={off || undefined}
              style={{
                width: sl.w,
                height: sl.h,
                zIndex: sl.z,
                opacity: sl.op,
                transform: `translate(-50%, -50%) translateX(${Math.round(sl.x)}px) rotateY(${sl.rot}deg)`,
                pointerEvents: off ? "none" : undefined,
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (d) p.onStep(d);
              }}
              title={d ? `เลื่อนช่วงไป${d < 0 ? "ก่อน" : "หลัง"}หน้า ${Math.abs(d)} เฟรม` : undefined}
              aria-label={`เฟรม ${k.toLocaleString("en-US")}`}
              data-rpkside={d || undefined}
              data-rpkcard={k}
            >
              {u ? <img src={u} alt="" draggable={false} /> : <span className="spinner" />}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={"rpk-arrow l btn btn-ghost btn-icon" + (p.n > 0 ? "" : " btn-wait")}
        aria-disabled={p.n <= 0 || undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (p.n > 0) p.onStep(-1);
        }}
        title="เลื่อนช่วงไปก่อนหน้า 1 เฟรม"
        data-rpkarrow="-1"
      >
        <IbFramePrev size={20} />
      </button>
      <button
        type="button"
        className={"rpk-arrow r btn btn-ghost btn-icon" + (p.n < p.count - 1 ? "" : " btn-wait")}
        aria-disabled={p.n >= p.count - 1 || undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (p.n < p.count - 1) p.onStep(1);
        }}
        title="เลื่อนช่วงไปหลัง 1 เฟรม"
        data-rpkarrow="1"
      >
        <IbFrameNext size={20} />
      </button>
    </div>
  );
}
