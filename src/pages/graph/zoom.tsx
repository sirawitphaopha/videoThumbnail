/* หน้ากราฟเสียง แถบภาพรวมทั้งไฟล์ ปุ่มซูมเวลา ซูมแนวตั้ง ซูมความถี่ แถบเลื่อนเวลา และตัวต่อแถบช่องเป็นรูปเดียว
   แยกจาก GraphPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 1.5) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { useEffect, useRef } from "react";
import { useLatestRef } from "../../lib/useLatestRef";
import { tfmt } from "./common";

/** แถบเลื่อนซูมเวลาแนวนอน อยู่ระหว่างปุ่มแว่นขยายซูมออกกับซูมเข้า (พี่กัน 7 พ.ย. 2569 *"เรามีย่อขยายเเนวตั้งเเล้ว ยังเหลือย่อขยายเเนวนอนนะ"* · *"เอาตอนนี้เลย"*)
   ซ้ายสุดเห็นทั้งไฟล์ ขวาสุดครึ่งวินาที สเกลล็อก · ซูมรอบกลางช่วงที่ดูอยู่ · กดที่แถบกระโดด · หมุนล้อเมาส์บนแถบ · ลูกศรซ้ายขวา · Home ทั้งไฟล์ End ครึ่งวินาที */
/** ซูมแนวนอนลึกสุด 0.01 วินาที เห็นทีละตัวอย่างเสียง (เดิม 0.5 วินาที พี่กันถาม 11 พ.ย. 2569 "ซูมได้มากกว่านี้ได้มั้ย") */
export const HZ_MIN = 0.01;
/** หน่วยช่วงของการซูมแกนความถี่ในหน้าความถี่เฉลี่ย คงค่าเดิม ไม่ผูกกับซูมแนวนอน */
export const PSD_HZ_UNIT = 0.5;
export function HZoom({
  dur,
  span,
  onSpan,
  name = "ซูมเวลา",
  text,
  onBusy,
}: {
  dur: number;
  span: number;
  onSpan: (s: number) => void;
  name?: string;
  text?: string;
  onBusy?: (on: boolean) => void;
}) {
  const root = useRef<HTMLSpanElement>(null),
    track = useRef<HTMLSpanElement>(null),
    drag = useRef(false);
  const ok = dur > HZ_MIN * 1.01,
    L = Math.log(Math.max(dur, HZ_MIN * 1.01) / HZ_MIN);
  const pos = ok ? Math.max(0, Math.min(1, Math.log(dur / Math.max(HZ_MIN, Math.min(dur, span))) / L)) : 0;
  const fromX = (x: number) => {
    const r = track.current!.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (x - r.left) / r.width));
    return dur * Math.exp(-p * L);
  };
  const curRef = useLatestRef(span);
  useEffect(() => {
    const el = root.current;
    if (!el || !ok) return;
    const fn = (e: WheelEvent) => {
      e.preventDefault();
      onSpan(curRef.current * (e.deltaY < 0 ? 0.8 : 1.25));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [onSpan, ok, curRef]);
  const key = (e: React.KeyboardEvent) => {
    const m: Record<string, number> = {
      ArrowRight: 0.8,
      ArrowUp: 0.8,
      ArrowLeft: 1.25,
      ArrowDown: 1.25,
      PageUp: 0.5,
      PageDown: 2,
    };
    if (m[e.key]) {
      e.preventDefault();
      onSpan(span * m[e.key]);
    } else if (e.key === "Home") {
      e.preventDefault();
      onSpan(dur);
    } else if (e.key === "End") {
      e.preventDefault();
      onSpan(HZ_MIN);
    }
  };
  return (
    <span className={"hzoom" + (ok ? "" : " off")} ref={root} data-hzoom>
      <span
        className="track"
        ref={track}
        onPointerDown={(e) => {
          if (!ok) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = true;
          onBusy?.(true);
          onSpan(fromX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (drag.current) onSpan(fromX(e.clientX));
        }}
        onPointerUp={() => {
          if (drag.current) onBusy?.(false);
          drag.current = false;
        }}
        onPointerCancel={() => {
          if (drag.current) onBusy?.(false);
          drag.current = false;
        }}
      >
        <span className="fill" style={{ width: pos * 100 + "%" }} />
        <span
          className="knob"
          role="slider"
          aria-orientation="horizontal"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pos * 100)}
          aria-valuetext={text ?? `ช่วงที่ดู ${tfmt(Math.min(dur, span))}`}
          tabIndex={ok ? 0 : -1}
          title={`${text ?? `ช่วงที่ดู ${tfmt(Math.min(dur, span))}`} ลากขวาเพื่อซูมเข้า ลากซ้ายเพื่อซูมออก`}
          style={{ left: pos * 100 + "%" }}
          onKeyDown={key}
          data-hzknob
        />
      </span>
    </span>
  );
}

// ช่วงซูมแนวตั้งสมมาตร 1/8 ถึง 8 เท่า ค่า 1 เท่าอยู่กลางแถบพอดี (เดิม 0.25 ถึง 8 เท่า 1 เท่าอยู่ต่ำกว่ากลาง พี่กันทัก 11 พ.ย. 2569 "ซูมเเนวตั้ง มันไม่อยู่กลาง")
const VZ_MIN = 0.125,
  VZ_MAX = 8;
/** ค่าขยายแนวตั้งในช่วงที่รับ · ใกล้ 1 2 4 เท่า (ไม่เกิน 4%) ดูดเข้าหา ปุ่ม 1× 2× 4× จะติดตาม */
const vzClamp = (v: number) => {
  const c = Math.max(VZ_MIN, Math.min(VZ_MAX, v));
  return [1, 2, 4].find((k) => Math.abs(c / k - 1) < 0.04) ?? Math.round(c * 100) / 100;
};
export const vzTxt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "")) + "×";

/** แถบเลื่อนแนวตั้งขวามือรูปคลื่น บีบหรือยืดคลื่น (พี่กัน 7 พ.ย. 2569 *"ขอเส้นเเนวตั้ง ที่เอาไว้เลื่อนบีบเส้นกราฟด้วย เพราะตามรูป ตัวกราฟมันเกินกรอบไป"*)
   ลากขึ้นยืด ลากลงบีบ · สเกลล็อก 0.125 ถึง 8 เท่า · ขีดขวางคือ 1 เท่า ยอดเต็มสเกลชนขอบกรอบพอดี ต่ำกว่านั้นคลื่นไม่ล้นกรอบ
   กดที่แถบกระโดดไปจุดนั้น · หมุนล้อเมาส์บนแถบ · ลูกศรขึ้นลง · PageUp PageDown ทีละสองเท่า · ดับเบิลคลิกกลับ 1 เท่า */
export function VZoom({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const root = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null),
    drag = useRef(false);
  const L = Math.log(VZ_MAX / VZ_MIN),
    pos = (v: number) => (Math.log(v / VZ_MIN) / L) * 100;
  const fromY = (y: number) => {
    const r = track.current!.getBoundingClientRect();
    const p = 1 - Math.max(0, Math.min(1, (y - r.top) / r.height));
    return vzClamp(VZ_MIN * Math.exp(p * L));
  };
  const curRef = useLatestRef(value);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fn = (e: WheelEvent) => {
      e.preventDefault();
      onChange(vzClamp(curRef.current * (e.deltaY < 0 ? 1.25 : 0.8)));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [onChange, curRef]);
  const key = (e: React.KeyboardEvent) => {
    const m: Record<string, number> = {
      ArrowUp: 1.25,
      ArrowRight: 1.25,
      ArrowDown: 0.8,
      ArrowLeft: 0.8,
      PageUp: 2,
      PageDown: 0.5,
    };
    if (m[e.key]) {
      e.preventDefault();
      onChange(vzClamp(value * m[e.key]));
    } else if (e.key === "Home") {
      e.preventDefault();
      onChange(VZ_MIN);
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(VZ_MAX);
    }
  };
  const ic = (d: string) => (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
  return (
    <div className="vzoom" ref={root} data-vzoom>
      <span className="ic" title="ลากขึ้น ยืดคลื่น">
        {ic("M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4")}
      </span>
      <div
        className="track"
        ref={track}
        onDoubleClick={() => onChange(1)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = true;
          onChange(fromY(e.clientY));
        }}
        onPointerMove={(e) => {
          if (drag.current) onChange(fromY(e.clientY));
        }}
        onPointerUp={() => {
          drag.current = false;
        }}
        onPointerCancel={() => {
          drag.current = false;
        }}
      >
        <i className="fit" style={{ bottom: pos(1) + "%" }} title="1 เท่า ยอดเต็มสเกลชนขอบพอดี" />
        <div
          className="knob"
          role="slider"
          aria-orientation="vertical"
          aria-label="ขยายแนวตั้ง"
          aria-valuemin={VZ_MIN}
          aria-valuemax={VZ_MAX}
          aria-valuenow={value}
          aria-valuetext={vzTxt(value)}
          tabIndex={0}
          title={`ขยายแนวตั้ง ${vzTxt(value)} ลากขึ้นเพื่อยืด ลากลงเพื่อบีบ และดับเบิลคลิกเพื่อกลับเป็น 1 เท่า`}
          style={{ bottom: pos(value) + "%" }}
          onKeyDown={key}
          data-vzknob
        />
      </div>
      <span className="ic" title="ลากลง บีบคลื่น">
        {ic("M4 12h16M12 3v5M9 5.5l3 3 3-3M12 21v-5M9 18.5l3-3 3 3")}
      </span>
    </div>
  );
}

const FZ_MAX = 16;
const fzClamp = (v: number) => {
  const c = Math.max(1, Math.min(FZ_MAX, v));
  return [1, 2, 4, 8, 16].find((k) => Math.abs(c / k - 1) < 0.04) ?? Math.round(c * 100) / 100;
};
/** ซูมแนวตั้งหน้าวิเคราะห์ (พี่กันขอ 9 พ.ย. 2569 "มีซูมตามเเนวนอนเเล้ว เเต่ไม่มีซูมเเนวตั้งเเฮะ") · หน้าตาแบบแถบบีบยืดหน้ารูปคลื่น · 1 ถึง 16 เท่า ดับเบิลคลิกกลับ 1 เท่า */
export function FZoom({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const root = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null),
    drag = useRef(false);
  const curRef = useLatestRef(value);
  const L = Math.log(FZ_MAX),
    pos = (v: number) => (Math.log(v) / L) * 100;
  const fromY = (y: number) => {
    const r = track.current!.getBoundingClientRect();
    return fzClamp(Math.exp((1 - Math.max(0, Math.min(1, (y - r.top) / r.height))) * L));
  };
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fn = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onChange(fzClamp(curRef.current * (e.deltaY < 0 ? 1.25 : 0.8)));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [onChange, curRef]);
  const key = (e: React.KeyboardEvent) => {
    const m: Record<string, number> = {
      ArrowUp: 1.25,
      ArrowRight: 1.25,
      ArrowDown: 0.8,
      ArrowLeft: 0.8,
      PageUp: 2,
      PageDown: 0.5,
    };
    if (m[e.key]) {
      e.preventDefault();
      onChange(fzClamp(value * m[e.key]));
    } else if (e.key === "Home") {
      e.preventDefault();
      onChange(1);
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(FZ_MAX);
    }
  };
  const ic = (d: string) => (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
  return (
    <div className="vzoom" ref={root} data-fzoom>
      <span className="ic" title="ลากขึ้น ขยาย">
        {ic("M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4")}
      </span>
      <div
        className="track"
        ref={track}
        onDoubleClick={() => onChange(1)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = true;
          onChange(fromY(e.clientY));
        }}
        onPointerMove={(e) => {
          if (drag.current) onChange(fromY(e.clientY));
        }}
        onPointerUp={() => {
          drag.current = false;
        }}
        onPointerCancel={() => {
          drag.current = false;
        }}
      >
        <div
          className="knob"
          role="slider"
          aria-orientation="vertical"
          aria-label="ซูมแนวตั้ง"
          aria-valuemin={1}
          aria-valuemax={FZ_MAX}
          aria-valuenow={value}
          aria-valuetext={vzTxt(value)}
          tabIndex={0}
          title={`ซูมแนวตั้ง ${vzTxt(value)} ลากขึ้นเพื่อขยาย ลากลงเพื่อย่อ และดับเบิลคลิกเพื่อกลับเป็น 1 เท่า`}
          style={{ bottom: pos(value) + "%" }}
          onKeyDown={key}
          data-fzknob
        />
      </div>
      <span className="fzval" data-fzval>
        {vzTxt(value)}
      </span>
    </div>
  );
}
