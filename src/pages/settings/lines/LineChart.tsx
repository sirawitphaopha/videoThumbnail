/* กราฟพื้นที่ซ้อนของหัวข้อบรรทัดโค้ด ทุก commit ตามลำดับ ปักหมุดเลขรุ่น ชี้แล้วขึ้นตัวเลขของ commit นั้น (BUGS ข้อ 160)
   แกนนอนเว้นระยะเท่ากันทุก commit ไม่ใช่ตามเวลา (หลาย commit ในวันเดียวกันจะได้ไม่เบียด) ป้ายวันที่ใต้แกนบอกเวลา
   แต่ละชั้นเว้นเส้นสีพื้นบาง ๆ คั่น (สกิลกราฟ ข้อเว้นช่องระหว่างพื้นที่ซ้อน) · สีของชั้นตามกลุ่มหรือชนิดบรรทัด ไม่เปลี่ยนตามจำนวนที่เลือก
   ซูมแบบหน้ากราฟเสียง Ctrl หมุนล้อซูมตรงที่ชี้ Shift หมุนล้อหรือกดลากเลื่อน เส้น commit ย่อยขึ้นเมื่อซูมจนห่างพอ (BUGS ข้อ 214) */
import { useEffect, useMemo, useRef, useState } from "react";
import { KIND_NAMES, groupColor, kindColor, shownVer, type Group, type Point } from "./lineData";
import { cntOf, fmt, niceTicks, thDate, type Filter } from "./lineCalc";
import type { Stack } from "./useLineFilter";
import { COMMIT_GAP_PX, type LineZoom } from "./useLineZoom";
import { TimeScroll, VZoom } from "../../graph/zoom";
import LineZoomBar from "./LineZoomBar";
import { HOT_VERS, milestoneHits } from "./lineMarks";

// แถบซูมแนวตั้งอยู่ในระยะขอบขวาของการ์ด ไม่ดันกราฟ ขอบขวาคง 14 (BUGS ข้อ 214.6)
const H0 = 284, ML = 58, MR = 14, MT = 38, MB = 28;

/** ชื่องานจากข้อความ commit · จุดกลางที่ใช้คั่นวลีเปลี่ยนเป็นจุลภาค ตามกฎข้อความบนจอ */
const subj = (s: string) => s.replace(/\s*·\s*/g, ", ");

type Series = { key: string; name: string; color: string; vals: number[] };
type Pt = { d: string; v: string | null; vm: 0 | 1; s: string; n: Point["n"]; now?: boolean; h?: string };

export default function LineChart({ points, now, groups, filter, stack, dark, z }: { points: Point[]; now?: Pt; groups: Group[]; filter: Filter; stack: Stack; dark: boolean; z: LineZoom }) {
  const box = useRef<HTMLDivElement>(null);
  const svgBox = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(760);
  const [H, setH] = useState(H0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    // สูงยาวถึงขอบล่างหน้าต่างตอนเลื่อนอยู่บนสุด ไม่เตี้ยกว่า 284 เดิม (BUGS ข้อ 207 พี่กันสั่ง "ขยายกราฟให้เต็มจอ")
    const fit = () => {
      setW(Math.max(320, Math.round(el.clientWidth)));
      const sv = svgBox.current; if (!sv) return;
      // กล่องที่เลื่อนจริงคือกล่องแรกที่ครอบอยู่และเลื่อนแนวตั้งได้ (.setcard ไม่ได้เลื่อนเอง BUGS ข้อ 207.1)
      let sc: HTMLElement | null = el.parentElement;
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const r = sv.getBoundingClientRect(), top = r.top + (sc?.scrollTop ?? 0);
      // เผื่อที่ให้หัวคอลัมน์ตารางโผล่ที่ขอบล่าง (BUGS ข้อ 207.1) วัดจากขอบล่างกราฟถึงขอบล่างหัวคอลัมน์
      const th = el.closest(".setcard")?.querySelector("[data-lines-table] thead")?.getBoundingClientRect();
      const below = th ? Math.max(0, th.bottom - r.bottom) : 0;
      setH(Math.max(H0, Math.round(window.innerHeight - top - below - 8)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el); window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, []);

  const pts: Pt[] = useMemo(() => (now ? [...points, now] : points), [points, now]);
  const series: Series[] = useMemo(() => {
    if (stack === "group") return groups.filter((g) => filter.groups.includes(g.id)).map((g) => ({ key: g.id, name: g.name, color: groupColor(g.id, dark), vals: pts.map((p) => cntOf(p.n[g.id], filter)) }));
    return ([0, 1, 2] as const).filter((k) => filter.kinds[k]).map((k) => ({ key: "k" + k, name: KIND_NAMES[k], color: kindColor(k, dark), vals: pts.map((p) => filter.groups.reduce((s, g) => s + (p.n[g]?.[k] ?? 0), 0)) }));
  }, [pts, groups, filter, stack, dark]);

  const N = pts.length, pw = w - ML - MR, ph = H - MT - MB;
  // ยืดแนวตั้ง 1 เท่าคือยอดสูงสุดชนขอบพอดี ยืดแล้วส่วนที่สูงเกินถูกตัด (BUGS ข้อ 214.4) ค่าอยู่ใน useLineZoom
  const { vz, setVz } = z;
  const { a, b, span } = z;
  const tot = pts.map((_, i) => series.reduce((s, x) => s + x.vals[i], 0));
  const ticks = niceTicks(Math.max(1, ...tot) / vz);
  const top = ticks[ticks.length - 1] || 1;
  const X = (i: number) => ML + (N <= 1 ? pw / 2 : ((i - a) / (span || 1)) * pw);
  const Y = (v: number) => MT + ph - (v / top) * ph;
  const inView = (i: number) => i >= a - 0.001 && i <= b + 0.001;
  // เส้น commit ย่อยขึ้นเมื่อซูมจน commit ห่างกันอย่างน้อย COMMIT_GAP_PX จุด (BUGS ข้อ 214)
  const showCommits = N > 1 && pw / (span || 1) >= COMMIT_GAP_PX;

  // พื้นที่ซ้อนจากล่างขึ้นบน ชั้นแรกอยู่ล่างสุด · วาดทุกจุด ตัดด้วย clipPath เหลือช่วงที่ดู
  const cum = new Array(N).fill(0);
  const areas = series.map((s) => {
    const lo = cum.slice(); s.vals.forEach((v, i) => { cum[i] += v; });
    const up = pts.map((_, i) => `${X(i).toFixed(1)},${Y(cum[i]).toFixed(1)}`);
    const down = pts.map((_, i) => `${X(i).toFixed(1)},${Y(lo[i]).toFixed(1)}`).reverse();
    return { s, d: `M${up.join("L")}L${down.join("L")}Z`, edge: `M${up.join("L")}` };
  });

  // ซูมจนช่วงที่เห็นไม่เกิน 2 วัน ป้ายบอกเวลาด้วย และไม่ตัดป้ายวันเดียวกันทิ้ง (BUGS ข้อ 214.8 พี่กันว่า "ถ้าซูมเยอะๆ กราฟนอนใส่เวลาได้นะ")
  const dA = pts[Math.max(0, Math.ceil(a - 0.001))]?.d ?? "", dB = pts[Math.min(N - 1, Math.floor(b + 0.001))]?.d ?? "";
  // เห็นไม่เกิน 40 commit ก็บอกเวลา (ช่วงที่มีจุดตอนนี้ วันห่างได้หลายวันทั้งที่ซูมลึก)
  const withTime = N > 0 && (span <= 40 || (Date.parse(dB.slice(0, 10)) - Date.parse(dA.slice(0, 10))) / 86400000 <= 2);
  const axisLab = (i: number) => (pts[i].now ? "ตอนนี้" : withTime ? `${thDate(pts[i].d)} ${pts[i].d.slice(11, 16)}` : thDate(pts[i].d));
  // หมุดรุ่นในช่วงที่ดู ป้ายสองแถวสลับกัน ป้ายที่ชิดป้ายก่อนหน้าในแถวเดียวกันเกินไปไม่เขียน (ชี้ที่กราฟยังเห็นเลขรุ่น)
  const rowEnd = [-1e9, -1e9];
  // รุ่นเด่นจองแถวบนก่อนเสมอ ป้ายรุ่นอื่นที่ทับช่วงนั้นในแถวบนย้ายลงแถวล่างหรือไม่เขียน (BUGS ข้อ 481)
  const lab = (p: Pt) => (withTime ? `${shownVer(p.v)} ${p.d.slice(11, 16)}` : shownVer(p.v));
  const hotSpan = pts.map((p, i) => ({ p, i })).filter(({ p, i }) => p.vm && inView(i) && HOT_VERS.includes(shownVer(p.v))).map(({ p, i }) => { const hw = (lab(p).length * 6.4 + 6) / 2 + 4; return [X(i) - hw, X(i) + hw]; });
  const marks = pts.map((p, i) => ({ p, i })).filter(({ p, i }) => p.vm && inView(i)).map(({ p, i }) => {
    // ซูมจนบอกเวลา เลขรุ่นมีเวลาต่อท้าย (BUGS ข้อ 214.9)
    const x = X(i), label = lab(p), wid = label.length * 6.4 + 6, hot = HOT_VERS.includes(shownVer(p.v));
    const clash = (l: number, r: number) => hotSpan.some(([a0, b0]) => l < b0 && r > a0);
    const row = hot ? 0 : x - wid / 2 > rowEnd[0] + 4 && !clash(x - wid / 2, x + wid / 2) ? 0 : x - wid / 2 > rowEnd[1] + 4 ? 1 : -1;
    if (row >= 0) rowEnd[row] = Math.max(rowEnd[row], x + wid / 2);
    // เลขรุ่นที่ชิดขอบขยับเข้าให้อยู่ในกราฟทั้งตัว ไม่ถูกตัด (BUGS ข้อ 214.5)
    return { x, label, ver: shownVer(p.v), row, hot, tx: Math.max(ML + wid / 2, Math.min(w - 2 - wid / 2, x)) };
  });
  // หลักไมล์ของตัวโปรแกรม ป้ายวางในกราฟใต้ขอบบน ฝั่งที่มีที่ว่าง (จุดอยู่ครึ่งขวาวางป้ายทางซ้ายของเส้น)
  const miles = useMemo(() => milestoneHits(pts, groups), [pts, groups]);
  // จุดทองอยู่ขอบบนของชั้นตัวโปรแกรม (ซ้อนตามกลุ่ม ชั้นตัวโปรแกรมอยู่ล่างสุด) ซ้อนตามชนิดหรือไม่ได้เลือกกลุ่มตัวโปรแกรม วางที่ยอดรวม
  const liveIds = groups.filter((g) => g.live).map((g) => g.id as string);
  const progAt = (i: number) => { const v = stack === "group" ? series.filter((x) => liveIds.includes(x.key)).reduce((t, x) => t + x.vals[i], 0) : 0; return v > 0 ? v : tot[i]; };
  // ป้ายวันที่ใต้แกน ราวห้าตำแหน่งเว้นเท่ากันในช่วงที่ดู ไม่ซ้ำวันกัน
  // ตอนบอกเวลา ป้ายแรกกับป้ายที่ขึ้นวันใหม่มีวันที่ ป้ายอื่นมีแค่เวลา ไม่ใส่วันที่ซ้ำทุกป้าย (BUGS ข้อ 214.9)
  const shortLab = (i: number, k: number) => { if (!withTime || pts[i].now) return axisLab(i); const prev = k > 0 ? dateIdx[k - 1] : -1; return prev >= 0 && !pts[prev].now && pts[prev].d.slice(0, 10) === pts[i].d.slice(0, 10) ? pts[i].d.slice(11, 16) : axisLab(i); };
  const dateIdx: number[] = [];
  if (withTime) {
    // ตอนบอกเวลา ไล่ทุก commit ในช่วงที่เห็น วางป้ายทุกจุดที่ไม่ทับป้ายก่อนหน้า ซูมลึกพอทุก commit มีเวลาของตัวเอง (BUGS ข้อ 214.10 พี่กันทัก "12.06 เวลาไม่ขึ้น")
    let lastR = -1e9;
    for (let i = Math.max(0, Math.ceil(a - 0.001)); i <= Math.min(N - 1, Math.floor(b + 0.001)); i++) {
      const prev = dateIdx[dateIdx.length - 1];
      const lab = pts[i].now ? "ตอนนี้" : prev != null && !pts[prev].now && pts[prev].d.slice(0, 10) === pts[i].d.slice(0, 10) ? pts[i].d.slice(11, 16) : axisLab(i);
      const half = (lab.length * 6.6 + 8) / 2, x = X(i);
      if (x - half >= lastR) { dateIdx.push(i); lastR = x + half; }
    }
  } else for (let k = 0; k < 6 && N > 0; k++) { const i = Math.round(a + (k / 5) * span); const lab = axisLab(i); if (!dateIdx.some((j) => axisLab(j) === lab)) dateIdx.push(i); }

  const idxAt = (clientX: number) => {
    const r = svgBox.current?.getBoundingClientRect(); if (!r) return 0;
    return a + ((clientX - r.left - ML) / pw) * span;
  };
  // กดลากเลื่อนช่วงที่ดูตอนซูมอยู่ (แบบหน้ากราฟเสียง) ระหว่างลากไม่ขึ้นกล่องตัวเลข
  const drag = useRef<{ x: number; c: number } | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (drag.current) { z.panTo(drag.current.c - ((e.clientX - drag.current.x) / pw) * span); return; }
    // ชี้ชิดขอบซ้ายขวาไม่เกิน 3 จุดได้จุดแรกกับจุดสุดท้ายในช่วงที่ดูเสมอ ดูทั้งหมดแต่ละ commit ห่างไม่ถึงจุดเดียว ปัดเศษแล้วขอบขวาตกไป commit ก่อนตอนนี้ (BUGS ข้อ 482.1)
    const rx = e.clientX - (svgBox.current?.getBoundingClientRect().left ?? 0);
    const i = N <= 1 ? 0 : rx >= ML + pw - 3 ? Math.floor(b + 0.001) : rx <= ML + 3 ? Math.ceil(a - 0.001) : Math.round(idxAt(e.clientX));
    setHover(Math.max(Math.ceil(a - 0.001), Math.min(Math.floor(b + 0.001), i)));
  };
  // Ctrl หมุนล้อ ซูมตรงที่ชี้ · Shift หมุนล้อ หรือเลื่อนแนวนอนของทัชแพด เลื่อนซ้ายขวา · หมุนล้อเฉย ๆ เลื่อนหน้าตามปกติ
  useEffect(() => {
    const el = svgBox.current; if (!el) return;
    const fn = (e: WheelEvent) => {
      if (e.ctrlKey) { e.preventDefault(); z.zoomBy(e.deltaY < 0 ? 0.5 : 2, idxAt(e.clientX)); }
      else if (z.zoomed && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) { e.preventDefault(); z.panTo((a + b) / 2 + ((e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) / Math.max(1, pw)) * span); }
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  });
  const hp = hover != null && !grabbing ? pts[hover] : null;
  const tipLeft = hover != null && X(hover) > w * 0.62;

  return (
    <div className="lst-chart" ref={box} data-lines-chart>
      <LineZoomBar z={z} where="above" />
      <svg ref={svgBox} width={w} height={H} role="img" aria-label={`กราฟบรรทัดโค้ด ${N} จุด ตั้งแต่ ${N ? thDate(pts[0].d) : ""} ถึงตอนนี้ ล่าสุดรวม ${fmt(tot[N - 1] ?? 0)} บรรทัด`}>
        <defs><clipPath id="lst-clip"><rect x={ML} y={0} width={pw} height={H} /></clipPath><clipPath id="lst-clip-plot"><rect x={ML} y={MT - 4} width={pw} height={ph + 4} /></clipPath></defs>
        {ticks.map((t) => <g key={t}><line x1={ML} x2={w - MR} y1={Y(t)} y2={Y(t)} className="lst-grid" /><text x={ML - 8} y={Y(t) + 4} textAnchor="end" className="lst-axis">{fmt(t)}</text></g>)}
        <g clipPath="url(#lst-clip)">
          <g clipPath="url(#lst-clip-plot)">
            {areas.map((ar) => <path key={ar.s.key} d={ar.d} fill={ar.s.color} opacity={hover != null ? 0.92 : 1} data-lines-area={ar.s.key} />)}
            {areas.map((ar) => <path key={ar.s.key + "e"} d={ar.edge} className="lst-edge" />)}
          </g>
          {/* เส้น commit ที่ไม่ใช่รุ่น บางกว่าเส้นรุ่น จุดสีที่หัวเส้นแทนเลขรุ่น วาดก่อนเส้นรุ่น ขึ้นเฉพาะตอนซูมจนห่างพอ (BUGS ข้อ 212 214) */}
          {showCommits && pts.map((p, i) => (p.vm || p.now || !inView(i) ? null : <g key={"c" + i} data-lines-commit={i}>
            <line x1={X(i)} x2={X(i)} y1={MT - 4} y2={MT + ph} className="lst-cline" />
            <circle cx={X(i)} cy={MT - 6} r={2} className="lst-cdot" />
          </g>))}
          {marks.map((m) => <line key={m.label + m.x} x1={m.x} x2={m.x} y1={MT - 4} y2={MT + ph} className={m.hot ? "lst-mark hot" : "lst-mark"} data-lines-mark={m.ver} data-lines-hot={m.hot ? "" : undefined} />)}
          {miles.filter((m) => inView(m.i)).map((m) => { const x = X(m.i), left = x > ML + pw / 2, cy = Y(progAt(m.i)), y = Math.max(MT + 2, Math.min(MT + ph - 26, cy - 30));
            return <g key={"m" + m.at} data-lines-milestone={m.at} data-lines-milestone-i={m.i}>
              <circle cx={x} cy={cy} r={5} className="lst-mile-dot" />
              <text x={left ? x - 10 : x + 10} y={y + 16} textAnchor={left ? "end" : "start"} className="lst-mile-lab" style={{ fill: dark ? "#f2b632" : "#a86f00" }}>★ {m.label}</text>
            </g>; })}
          {hover != null && !grabbing && <line x1={X(hover)} x2={X(hover)} y1={MT - 4} y2={MT + ph} className="lst-cross" />}
        </g>
        {/* เลขรุ่นอยู่นอกที่ตัด เลขที่ชิดขอบขวาไม่ถูกตัดครึ่ง (BUGS ข้อ 214.5) */}
        {marks.map((m) => (m.row >= 0 ? <text key={"t" + m.label + m.x} x={m.tx} y={m.row === 0 ? 12 : 29} textAnchor="middle" className={m.hot ? "lst-mlab hot" : "lst-mlab"} data-lines-mlab={m.label}>{m.label}</text> : null))}
        <line x1={ML} x2={w - MR} y1={MT + ph} y2={MT + ph} className="lst-base" />
        {/* ตอนบอกเวลา ป้ายอยู่กลางเส้นของตัวเอง ชิดขอบขยับเข้าให้อยู่ในกราฟทั้งตัว (BUGS ข้อ 214.10) */}
        {dateIdx.map((i, k) => { const lab = shortLab(i, k), half = (lab.length * 6.6 + 8) / 2; return withTime
          ? <text key={i} x={Math.max(ML + half - 4, Math.min(w - MR - half + 4, X(i)))} y={H - 8} textAnchor="middle" className="lst-axis">{lab}</text>
          : <text key={i} x={X(i)} y={H - 8} textAnchor={i === dateIdx[0] ? "start" : i === dateIdx[dateIdx.length - 1] ? "end" : "middle"} className="lst-axis">{lab}</text>; })}
        <rect x={ML} y={MT - 4} width={pw} height={ph + 4} fill="transparent" className={z.zoomed ? (grabbing ? "lst-hit grabbing" : "lst-hit grab") : "lst-hit"}
          onPointerMove={onMove} onPointerLeave={() => { if (!drag.current) setHover(null); }}
          onPointerDown={(e) => { if (!z.zoomed || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, c: (a + b) / 2 }; setGrabbing(true); }}
          onPointerUp={() => { drag.current = null; setGrabbing(false); }} onPointerCancel={() => { drag.current = null; setGrabbing(false); }} data-lines-hit />
      </svg>
      {/* แถบซูมแนวตั้งในที่ว่างขวาของกราฟ สูงเท่าพื้นที่กราฟ (BUGS ข้อ 214.4) */}
      <div className="lst-vzoom" style={{ top: (svgBox.current && box.current ? svgBox.current.getBoundingClientRect().top - box.current.getBoundingClientRect().top : 0) + MT - 4, height: ph + 4 }} data-lines-vzoom><VZoom value={vz} onChange={setVz} /></div>
      {/* จองที่แถบเลื่อนไว้ตลอด ซูมเข้าออกแล้วตารางข้างล่างไม่กระโดด (BUGS ข้อ 214.2) */}
      {z.zoomed ? <TimeScroll dur={z.full} t0={a} t1={b} left={ML} right={MR} onPan={z.panTo} /> : <div className="lst-tsph" aria-hidden="true" />}
      {hp && <div className={"lst-tip" + (tipLeft ? " left" : "")} style={{ top: (svgBox.current && box.current ? svgBox.current.getBoundingClientRect().top - box.current.getBoundingClientRect().top : 0) + 24, left: tipLeft ? undefined : X(hover!) + 12, right: tipLeft ? w - X(hover!) + 12 : undefined }} data-lines-tip>
        <div className="lst-tip-h">{hp.now ? "ตอนนี้ งานที่ยังไม่ขึ้นรุ่น" : `${thDate(hp.d)} ${hp.d.slice(11, 16)} น.`}{/* รหัส commit ทุกจุด รุ่นขึ้นเฉพาะ commit ที่ขยับเลขรุ่น (BUGS ข้อ 218) */}{hp.h && <span className="lst-tip-c">commit {hp.h.slice(0, 7)}</span>}{hp.vm === 1 && hp.v && <span className="lst-tip-v">รุ่น {shownVer(hp.v)}</span>}</div>
        {!hp.now && <div className="lst-tip-s">{subj(hp.s)}</div>}
        {series.slice().reverse().map((s) => <div key={s.key} className="lst-tip-r"><i style={{ background: s.color }} />{s.name}<b>{fmt(s.vals[hover!])}</b></div>)}
        <div className="lst-tip-r lst-tip-t">รวม<b>{fmt(tot[hover!])}</b></div>
      </div>}
    </div>
  );
}
