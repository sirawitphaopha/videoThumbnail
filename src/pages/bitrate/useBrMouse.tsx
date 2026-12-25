/* เมาส์บนกราฟ ซูม ปักจุด ค่าที่ชี้ และชิ้นเล็กที่ใช้หลายส่วน
   แยกจาก BitratePage.tsx (คอมโพเนนต์ BitrateModern) ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 3) เนื้อโค้ดยกมาทั้งก้อน */
import { Film as LuFilm } from "lucide-react";
import type { C3 } from "./brCtx";
import { useBrDrag } from "./useBrDrag";
import { kbps } from "./common";
import { Swap } from "../../components/icons";

export function useBrMouse(c: C3) {
  const { S, bars, hover, info, movies, path, pin, r, setPin, setZoom, span, total, z0, z1 } = c;
  const g1 = { ...c, ...useBrDrag(c) };
  const {
    pos,
    inPlot,
    sampleAt,
    pushZoom,
    zoomBy,
    setSpan,
    resetZoom,
    zKey,
    pickZ,
    preset,
    onDown,
    onMove,
    onUp,
    onWheel,
  } = g1;

  const hi = hover ? sampleAt(hover.t) : -1;
  const hb = hover ? (bars.find((b) => hover.t >= b.t0 && hover.t < b.t1) ?? null) : null;
  const pi = pin != null ? sampleAt(pin) : -1;
  const pv = pi >= 0 ? kbps(S.b[pi], S.t1[pi] - S.t0[pi]) : 0;
  const jumpI = (back: boolean) => {
    if (!S.n || pin == null) return;
    let i = pi < 0 ? 0 : pi;
    for (i += back ? -1 : 1; i >= 0 && i < S.n; i += back ? -1 : 1) if (S.typ[i] === "I") break;
    if (i < 0 || i >= S.n) return;
    const t = S.t0[i] + 0.0001;
    setPin(t);
    if (t < z0 || t > z1) {
      const a = Math.max(0, Math.min(total - span, t - span / 2));
      setZoom((z) => (z.length ? [...z.slice(0, -1), [a, a + span]] : z));
    }
  };
  const readPct =
    info && info.duration > 0 && r && isFinite(r.tmin)
      ? Math.min(100, Math.round(((r.readTo - r.tmin) / info.duration) * 100))
      : 0;
  const name = path ? (path.split(/[\\/]/).pop() ?? "") : "";
  const movieOf = (p: string) => movies.find((m) => m.path.toLowerCase() === p.toLowerCase());
  const film = (
    <Swap
      L={LuFilm}
      c={
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 3v18M16 3v18M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4" />
        </svg>
      }
    />
  );
  const extCard = (p: string) => {
    const e = p.match(/\.([^.\\/]+)$/)?.[1];
    return e ? <span className="rext">{e.toUpperCase()}</span> : null;
  };
  const thumbOf = (p: string) => {
    const m = movieOf(p);
    return m?.thumb ?? m?.linked?.[0]?.thumb ?? null;
  };
  return {
    pos,
    inPlot,
    sampleAt,
    pushZoom,
    zoomBy,
    setSpan,
    resetZoom,
    zKey,
    pickZ,
    preset,
    onDown,
    onMove,
    onUp,
    onWheel,
    hi,
    hb,
    pi,
    pv,
    jumpI,
    readPct,
    name,
    movieOf,
    film,
    extCard,
    thumbOf,
  };
}
