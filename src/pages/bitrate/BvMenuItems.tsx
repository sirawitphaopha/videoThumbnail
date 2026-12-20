/* แถวทั้งหมดในเมนูของบิตเรตแบบเดิม ไฟล์ล่าสุด แทร็ก วิธีคิด การแสดงผล เส้นกำกับ ซูม
   แยกจาก BvTop.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { MODES, hr, mi, sep } from "./classicParts";
import type { BvCtx } from "./bvCtx";

export default function BvMenuItems({ pg }: { pg: BvCtx }) {
  const {
    audio,
    auto,
    gaps,
    grad,
    gradHead,
    info,
    item,
    load,
    marks,
    mode,
    modeSel,
    noZoom,
    open,
    path,
    recent,
    running,
    setAuto,
    setGrad,
    setGradHead,
    setMarks,
    setMode,
    setSel,
    setShowCur,
    setTrack,
    setZoom,
    showCur,
    toggleGaps,
    track,
  } = pg;
  return (
    <>
      <div style={sep}>Open recent file</div>
      {recent.length ? (
        recent.map((p) => item(p.split(/[\\/]/).pop() ?? p, "", () => void open(p, mode), { d: "recent", k: p }))
      ) : (
        <div style={{ ...mi(true), cursor: "default" }}>
          <span style={{ width: 16 }} />
          ยังไม่มีไฟล์
        </div>
      )}
      <div style={hr} />
      {info && info.tracks.length > 1 && (
        <>
          <div style={sep}>Stream</div>
          {info.tracks.map((t) =>
            item(t.label, "", () => path && void open(path, modeSel, false, t.id), {
              d: "stream",
              on: info.track === t.id,
              k: "trk" + t.id,
            }),
          )}
          <div style={hr} />
        </>
      )}
      {MODES.map((m) =>
        item(m.label, m.key, () => setMode(m.id), {
          d: m.id,
          on: mode === m.id,
          off: audio && m.id !== "sec" && "กดไม่ได้เพราะไฟล์เสียงไม่มีคีย์เฟรมกับชนิดเฟรม",
        }),
      )}
      <div style={hr} />
      {item("Recalculate current file", "F5", () => path && void open(path, mode, true), {
        d: "recalc",
        off: !path && "กดไม่ได้เพราะยังไม่ได้เปิดไฟล์",
      })}
      {item(running ? "Stop calculation" : "Load file…", "", () => void load(), {
        d: running ? "stop" : "load",
        k: "load",
      })}
      <div style={hr} />
      {item("Standard scale mode", "Ctrl+A", () => setAuto((v) => !v), { d: "scale", on: !auto })}
      {item("Use fixed colors", "Ctrl+C", () => setGrad((v) => !v), { d: "fixed", on: !grad })}
      {item("Draw gradient headers", "Ctrl+D", () => setGradHead((v) => !v), { d: "heads", on: gradHead })}
      {item("Separate bars", "", toggleGaps, { d: "gaps", on: gaps })}
      <div style={hr} />
      {item("Average bitrate line", "Ctrl+Click", () => setMarks((m) => ({ ...m, avg: !m.avg })), {
        d: "avg",
        on: marks.avg,
      })}
      {item("Maximum bitrate line", "Shift+Click", () => setMarks((m) => ({ ...m, max: !m.max })), {
        d: "max",
        on: marks.max,
      })}
      {item("Minimum bitrate line", "Alt+Click", () => setMarks((m) => ({ ...m, min: !m.min })), {
        d: "min",
        on: marks.min,
      })}
      {item("Track mouse position", "Ctrl+RightClick", () => setTrack((v) => !v), { d: "track", on: track })}
      {item("Show cursor line", "Alt+RightClick", () => setShowCur((v) => !v), { d: "cursor", on: showCur })}
      {item("Zoom out", "Wheel up", () => setZoom((z) => z.slice(0, -1)), { d: "zoomout", off: noZoom })}
      {item(
        "Reset zoom",
        "",
        () => {
          setZoom([]);
          setSel(null);
        },
        { d: "reset", off: noZoom },
      )}
    </>
  );
}
