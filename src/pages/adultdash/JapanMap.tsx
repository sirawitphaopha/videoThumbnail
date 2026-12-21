/* แผนที่ญี่ปุ่นรายจังหวัดของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944 944.7 พี่กัน "เราขอเเมพประเทศญี่ปุ่นแยยย่อได้ไหม เเละมันซูมได้")
   เส้นจังหวัดจาก jpn-atlas 1.0.2 (BSD-3-Clause ข้อมูล Global Map Japan) แปลงเป็นเส้น SVG ไว้ใน japanPrefs.json
   สีเข้มตามจำนวนนักแสดงที่เกิด หมุนล้อซูมตรงตำแหน่งเมาส์ ลากเลื่อน ปุ่มซูมเข้าออก ปุ่มกลับเต็มประเทศ
   ชื่อจังหวัดเป็นโรมันจิ ญี่ปุ่นตัวเล็กใต้ (ข้อ 944.6 พี่กัน "ใส่โรมันจิด้วยนะ") · กดจังหวัดแล้วขึ้นรายชื่อ */
import { IbZoomIn, IbZoomOut, IcExpand } from "../../components/icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DashActress } from "../../lib/actressStats";
import MAP from "./japanPrefs.json";

/** ชื่อโรมันจิตามลำดับรหัสจังหวัด 01 ถึง 47 */
const ROMA = [
  "Hokkaido",
  "Aomori",
  "Iwate",
  "Miyagi",
  "Akita",
  "Yamagata",
  "Fukushima",
  "Ibaraki",
  "Tochigi",
  "Gunma",
  "Saitama",
  "Chiba",
  "Tokyo",
  "Kanagawa",
  "Niigata",
  "Toyama",
  "Ishikawa",
  "Fukui",
  "Yamanashi",
  "Nagano",
  "Gifu",
  "Shizuoka",
  "Aichi",
  "Mie",
  "Shiga",
  "Kyoto",
  "Osaka",
  "Hyogo",
  "Nara",
  "Wakayama",
  "Tottori",
  "Shimane",
  "Okayama",
  "Hiroshima",
  "Yamaguchi",
  "Tokushima",
  "Kagawa",
  "Ehime",
  "Kochi",
  "Fukuoka",
  "Saga",
  "Nagasaki",
  "Kumamoto",
  "Oita",
  "Miyazaki",
  "Kagoshima",
  "Okinawa",
];
const romaOf = (name: string) => ROMA[MAP.prefs.findIndex((p) => p.name === name)] ?? name;

/** 東京都 大阪府 神奈川県 เป็นชื่อจังหวัด · 北海道 คงเดิม · ไม่ใช่จังหวัดคืนค่าว่าง */
export function prefOf(hometown: string | undefined): string {
  const t = (hometown ?? "").trim();
  if (t.startsWith("北海道")) return "北海道";
  const name = t.replace(/[都府県].*$/, "");
  return MAP.prefs.some((p) => p.name === name) ? name : "";
}

type View = { x: number; y: number; k: number };
/* จุดกลางกรอบตรงกลางเกาะหลักสี่เกาะ (แนวนอน 170 ถึง 649 แนวตั้ง 7 ถึง 547) ไม่ใช่กลางข้อมูลทั้งหมด
   เพราะโอกินาวาอยู่ล่างซ้าย (32 ถึง 163 · 560 ถึง 623) ดึงกลางเยื้อง · กรอบกว้างพอให้โอกินาวายังอยู่ในกรอบ
   แบบนี้คือภาพที่พี่กันยืนยันว่ากลาง ห้ามเปลี่ยน (BUGS ข้อ 946 พี่กัน "อันนี้คือกลาง" · "กูก็บอกอยู่ว่านี่คือกลาง") */
const BOX = { x: 18, y: -83, w: 784, h: 720 };
const FULL: View = { x: 0, y: 0, k: 1 };

export default function JapanMap({
  list,
  onPick,
}: {
  list: DashActress[];
  onPick: (title: string, people: DashActress[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>(FULL);
  const [hover, setHover] = useState<{ name: string; n: number; x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(null);
  const by = new Map<string, DashActress[]>();
  for (const a of list) {
    const p = prefOf(a.hometown);
    if (p) by.set(p, [...(by.get(p) ?? []), a]);
  }
  const max = Math.max(1, ...[...by.values()].map((v) => v.length));
  // สเกลรากที่สอง จังหวัดที่มีคนน้อยยังเห็นสี ไม่โดนจังหวัดที่มากสุดกดจาง
  // ไล่ตามลำดับจาก 1 คนถึงคนมากสุด 0 ถึง 1 จังหวัดที่น้อยสุดอ่อนสุด มากสุดเข้มสุด (BUGS ข้อ 946 พี่กัน "ใส่ความเปรียบต่างสี")
  const shade = (n: number) => (n && max > 1 ? Math.sqrt((n - 1) / (max - 1)) : 0);
  // จุดภาพบนจอต่อหนึ่งหน่วยแผนที่ แผนที่วางกลางกล่องแบบพอดีด้านที่แคบกว่า ป้ายจึงคงขนาดบนจอ
  const [scr, setScr] = useState(1);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScr(el.getScreenCTM()?.a || 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /** จุดบนจอเป็นพิกัดแผนที่ */
  const toMap = (cx: number, cy: number) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  // ซูมรอบจุดหนึ่ง จุดนั้นอยู่ที่เดิมบนจอ ซูมได้ 1 ถึง 8 เท่า
  const zoomAt = (px: number, py: number, f: number) =>
    setView((v) => {
      const k = Math.min(8, Math.max(1, v.k * f));
      const x = px - ((px - v.x) * k) / v.k;
      const y = py - ((py - v.y) * k) / v.k;
      return k === 1 ? FULL : { x, y, k };
    });
  // ล้อเมาส์ต้องดักแบบไม่ passive หน้าจะได้ไม่เลื่อนตามตอนซูม
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  // ตัวดักล่าสุดตั้งหลังวาด ไม่แตะ ref ระหว่างวาด (oxlint react refs · BUGS ข้อ 970)
  useLayoutEffect(() => {
    wheel.current = (e) => {
      e.preventDefault();
      const p = toMap(e.clientX, e.clientY);
      zoomAt(p.x, p.y, e.deltaY < 0 ? 1.25 : 0.8);
    };
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const on = (e: WheelEvent) => wheel.current(e);
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);
  const font = 11.5 / scr / view.k;
  // ป้ายเรียงจากจังหวัดคนมากก่อน ป้ายที่ห่างป้ายที่วางแล้วไม่ถึง 34 จุดภาพบนจอไม่แสดง ซูมเข้าแล้วค่อยโผล่
  const tags: { code: string; i: number }[] = [];
  const placed: [number, number][] = [];
  MAP.prefs
    .map((p, i) => ({ p, i, n: by.get(p.name)?.length ?? 0 }))
    .filter((t) => t.n > 0)
    .sort((a, b) => b.n - a.n)
    .forEach(({ p, i }) => {
      const sx = (p.cx * view.k + view.x - BOX.x) * scr;
      const sy = (p.cy * view.k + view.y - BOX.y) * scr;
      if (placed.some(([x, y]) => Math.abs(x - sx) < 58 && Math.abs(y - sy) < 30)) return;
      placed.push([sx, sy]);
      tags.push({ code: p.code, i });
    });
  return (
    <div className="adash-map" data-adash-map>
      <svg
        ref={svg}
        viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}
        role="img"
        aria-label="แผนที่ญี่ปุ่นตามบ้านเกิด"
        onPointerDown={(e) => {
          // ยังไม่จับเมาส์ตอนกดลง การกดจังหวัดต้องถึงตัวจังหวัด จับเมื่อเริ่มลากจริง
          drag.current = { x: e.clientX, y: e.clientY, v: view, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          // ลากได้ทุกระดับซูม รวมตอนเห็นทั้งประเทศ (ข้อ 944.9 พี่กัน "กดลากไม่ได้")
          if (!d) return;
          const s = 1 / scr;
          const dx = (e.clientX - d.x) * s;
          const dy = (e.clientY - d.y) * s;
          if (!d.moved && Math.hypot(dx, dy) > 3) {
            d.moved = true;
            svg.current?.setPointerCapture(e.pointerId);
          }
          if (!d.moved) return;
          setView({ ...d.v, x: d.v.x + dx, y: d.v.y + dy });
        }}
        onPointerUp={() => {
          window.setTimeout(() => (drag.current = null), 0);
        }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {MAP.prefs.map((p) => {
            const n = by.get(p.name)?.length ?? 0;
            return (
              <path
                key={p.code}
                d={p.d}
                className={"adash-pref" + (n ? "" : " none") + (hover?.name === p.name ? " on" : "")}
                ref={(el) => el?.style.setProperty("--k", String(shade(n)))}
                strokeWidth={0.8 / view.k}
                data-pref={p.name}
                onPointerEnter={(e) => {
                  const r = svg.current?.getBoundingClientRect();
                  if (r) setHover({ name: p.name, n, x: e.clientX - r.left, y: e.clientY - r.top });
                }}
                onPointerLeave={() => setHover(null)}
                onClick={() => {
                  if (drag.current?.moved || !n) return;
                  onPick(`เกิดที่ ${romaOf(p.name)} (${p.name})`, by.get(p.name) ?? []);
                }}
              />
            );
          })}
          {/* ป้ายจังหวัดที่มีคน ซูมแล้วตัวหนังสือเท่าเดิมบนจอ */}
          {tags.map(({ i }) => {
            const p = MAP.prefs[i];
            if (!p) return null;
            const n = by.get(p.name)?.length ?? 0;
            return (
              <text key={p.code} x={p.cx} y={p.cy} className="adash-pref-tag" fontSize={font} textAnchor="middle">
                <tspan x={p.cx}>{ROMA[i]}</tspan>
                <tspan x={p.cx} dy={font * 1.05} fontSize={font * 0.8}>
                  {p.name} {n}
                </tspan>
              </text>
            );
          })}
        </g>
      </svg>
      {max > 0 && (
        <div className="adash-map-legend" aria-hidden>
          <span>1 คน</span>
          <i />
          <span>{max} คน</span>
        </div>
      )}
      {hover && (
        <div
          className="adash-map-tip"
          ref={(el) => el?.style.setProperty("transform", `translate(${hover.x + 12}px, ${hover.y + 12}px)`)}
        >
          <b>{romaOf(hover.name)}</b>
          <span>{hover.name}</span>
          <i>{hover.n} คน</i>
        </div>
      )}
      <div className="adash-map-zoom">
        <button type="button" aria-label="ซูมเข้า" onClick={() => zoomAt(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, 1.5)}>
          <IbZoomIn size={15} />
        </button>
        <button type="button" aria-label="ซูมออก" onClick={() => zoomAt(BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, 1 / 1.5)}>
          <IbZoomOut size={15} />
        </button>
        <button
          type="button"
          aria-label="กลับเต็มประเทศ"
          disabled={view.k === 1 && view.x === 0 && view.y === 0}
          onClick={() => setView(FULL)}
        >
          <IcExpand size={14} />
          ทั้งประเทศ
        </button>
      </div>
    </div>
  );
}
