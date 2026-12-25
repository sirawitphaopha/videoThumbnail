/* ของที่วางทับกราฟบิตเรต ช่วงที่เลือก หน้าว่าง ตัวเลือก และแถบเลื่อน (แยกจาก BvPlot.tsx BUGS ข้อ 1194) */
import type { BvCtx } from "./bvCtx";
import { btn, C } from "./classicParts";

/** แถบเลื่อนใต้กราฟ */
export function BvBar({ pg }: { pg: BvCtx }) {
  const { onBarDown, zoom, barRef, sel, z0, totalSec, zoomPct } = pg;
  return (
    <div
      onMouseDown={onBarDown}
      style={{ padding: "4px 0", margin: "-4px 0", cursor: zoom.length ? "grab" : "default" }}
      data-bv-zoomhit
    >
      <div
        ref={barRef}
        data-bv-zoombar
        style={{
          height: 6,
          position: "relative",
          background: zoom.length || sel ? "rgb(215,215,215)" : "transparent",
        }}
      >
        {zoom.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(z0 / totalSec) * 100}%`,
              width: `${Math.max(0.3, zoomPct)}%`,
              background: C.zoom,
            }}
          />
        )}
        {sel && (
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(sel[0] / totalSec) * 100}%`,
              width: `${Math.max(0.3, ((sel[1] - sel[0]) / totalSec) * 100)}%`,
              background: C.red,
            }}
          />
        )}
      </div>
    </div>
  );
}

/** ช่วงที่กำลังลากเลือก */
export function BvSel({ pg }: { pg: BvCtx }) {
  const { sel, xOf, span } = pg;
  return (
    <>
      {sel && (
        <div
          data-bv-sel
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: xOf(sel[0]),
            width: Math.max(1, xOf(sel[1]) - xOf(sel[0])),
            background: C.sel,
            borderLeft: `1px solid ${C.selEdge}`,
            borderRight: `1px solid ${C.selEdge}`,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "rgb(150,80,0)",
            fontWeight: 700,
          }}
        >
          {(((sel[1] - sel[0]) / span) * 100).toFixed(1)}%
        </div>
      )}
    </>
  );
}

/** ยังไม่เปิดไฟล์ */
export function BvEmpty({ pg }: { pg: BvCtx }) {
  const { path, gradHead } = pg;
  return (
    <>
      {!path && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            color: "rgb(120,120,120)",
            fontSize: 14,
          }}
          data-bv-empty
        >
          <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
            {/* ไล่สีแบบเดียวกับหัวกล่องทางขวา ตามเมนู Draw gradient headers (พี่กันสั่ง 13 พ.ย. 2569 "ปุ่มโหลดขอไล่สีเหมือนกัน") */}
            <defs>
              <linearGradient id="bvDropGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor={C.head1} />
                <stop offset="1" stopColor={gradHead ? C.head2 : C.head1} />
              </linearGradient>
            </defs>
            <circle cx="29" cy="29" r="29" fill="url(#bvDropGrad)" />
            <g
              transform="translate(14.5 14.5) scale(1.2)"
              fill="none"
              stroke="rgb(255,255,255)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
            </g>
          </svg>
          ลากไฟล์วิดีโอหรือไฟล์เสียงมาวางตรงนี้ หรือกด Load
        </div>
      )}
    </>
  );
}

/** เลือกแบบอ่านก่อนเริ่ม */
export function BvChoose({ pg }: { pg: BvCtx }) {
  const { choose, path, open, modeSel } = pg;
  return (
    <>
      {choose && choose.path === path && (
        <div
          data-bv-choose
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            background: C.win,
            cursor: "default",
          }}
        >
          <div style={{ marginBottom: 4, fontSize: 13 }}>
            Select stream ไฟล์นี้มี {choose.tracks.length} แทร็ก เลือกแทร็กที่จะดูบิตเรต
          </div>
          {choose.tracks.map((t) => (
            <button
              key={t.id}
              type="button"
              className="bv-btn"
              onClick={() => void open(path, modeSel, false, t.id)}
              data-bv-pick={t.id}
              style={{ ...btn, width: 240, textAlign: "left", padding: "0 10px" }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
