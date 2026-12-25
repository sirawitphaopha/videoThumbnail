/* แกนซ้าย ช่องขวา และแถบเลื่อน ของกราฟบิตเรต (แยกจาก BvPlot.tsx BUGS ข้อ 1194) */
import type { BvCtx } from "./bvCtx";
import { C, FONT, hms, kb, kbps } from "./classicParts";

/** ช่องขวา ความยาว และค่าตรงที่ชี้ */
export function BvSide({ pg }: { pg: BvCtx }) {
  const { head, info, zoom, zoomPct, setZoom, setSel, S, stats, cur, path, curType, jumpI, ci, curBar, md } = pg;
  return (
    <div style={{ width: 150, flex: "none", display: "flex", flexDirection: "column", gap: 4 }} data-bv-panel>
      <div style={{ marginBottom: 6 }}>
        <div style={head}>Total Time</div>
        <div style={{ padding: "8px 8px 0", minHeight: 18 }}>{info ? hms(info.duration) : ""}</div>
        {/* บรรทัด ZOOM กับปุ่มรีเซ็ตจองที่ไว้ตลอด ไม่ซูมก็ซ่อนแต่ไม่ดันของข้างล่าง (BUGS ข้อ 45 46) */}
        <div
          style={{
            padding: "2px 8px 0",
            display: "flex",
            alignItems: "center",
            gap: 6,
            visibility: zoom.length > 0 ? "visible" : "hidden",
          }}
          aria-hidden={zoom.length ? undefined : true}
        >
          <span
            style={{ flex: 1, fontSize: 11.5, color: C.zoom, fontWeight: 700, whiteSpace: "nowrap" }}
            data-bv-zoomflag
          >
            ZOOM {zoom.length} ({zoomPct.toFixed(1)}%)
          </span>
          <button
            type="button"
            className="bv-btn"
            onClick={() => {
              setZoom([]);
              setSel(null);
            }}
            disabled={!zoom.length}
            tabIndex={zoom.length ? 0 : -1}
            title="กลับไปดูทั้งไฟล์ แบบเดียวกับเมนู Reset zoom"
            data-bv-reset
            style={{
              flex: "none",
              height: 20,
              padding: "0 6px",
              borderRadius: 2,
              fontFamily: FONT,
              fontSize: 11.5,
              color: "rgb(0,0,0)",
            }}
          >
            Reset
          </button>
        </div>
      </div>
      {(
        [
          ["Average Bitrate", S.n ? kb(stats.avg) : ""],
          ["Peak", S.n ? kb(stats.peak) : ""],
        ] as const
      ).map(([h, v]) => (
        <div key={h} style={{ marginBottom: 6 }}>
          <div style={head}>{h}</div>
          <div style={{ padding: "8px 8px 0", minHeight: 18 }}>{v}</div>
        </div>
      ))}
      <div style={{ marginTop: "auto" }}>
        <div style={head}>Cursor</div>
        <div
          style={{ padding: "8px 8px 0", minHeight: 18, display: "flex", alignItems: "center", gap: 6 }}
          data-bv-curtime
        >
          <span>{cur != null && path ? hms(cur) : ""}</span>
          {curType && (
            <button
              type="button"
              onClick={(e) => jumpI(e.ctrlKey || e.shiftKey)}
              title="กดเพื่อไป I เฟรมถัดไป หรือกด Ctrl ค้างแล้วกดเพื่อย้อนไป I เฟรมก่อนหน้า"
              data-bv-ftype
              className="bv-ft"
              style={{
                borderRadius: 2,
                background: curType === "I" ? C.over : curType === "P" ? C.head2 : "rgb(255,255,255)",
                fontWeight: 700,
                fontSize: 11,
                padding: "0 5px",
                cursor: "pointer",
                fontFamily: FONT,
              }}
            >
              {curType}
            </button>
          )}
        </div>
        <div style={{ padding: "12px 8px 0", minHeight: 18, display: "flex" }} data-bv-curval>
          <span style={{ flex: 1 }}>
            {ci >= 0 ? kb(kbps(S.b[ci], S.t1[ci] - S.t0[ci])) : curBar ? kb(curBar.v) : ""}
          </span>
          {path && <span>({md.letter})</span>}
        </div>
      </div>
    </div>
  );
}

/** ตัวเลขแกนซ้าย */
export function BvAxis({ pg }: { pg: BvCtx }) {
  const { path, choose, yOf, maxV, lab, auto, top, box, info, axisFit, codec, fmt, md } = pg;
  return (
    <div style={{ width: 66, position: "relative", flex: "none" }} data-bv-axis>
      {path && !(choose && choose.path === path) && (
        <>
          {yOf(maxV) > 18 && (
            <div style={{ ...lab(yOf(maxV)), textAlign: "right", lineHeight: "16px" }}>
              <div>Max.</div>
              <div>{maxV}</div>
              <div>{auto ? "(A)" : "(S)"}</div>
            </div>
          )}
          {auto ? <div style={lab(10)}>{Math.round(top)}</div> : <div style={lab(yOf(maxV / 2))}>{maxV / 2}</div>}
          <div style={lab(box.h)}>0</div>
          {info && axisFit.info != null && (
            <div
              style={{ ...lab(axisFit.info), textAlign: "right", lineHeight: 1.35 }}
              title={info.profile || undefined}
            >
              <div>{codec}</div>
              {fmt && <div>{fmt}</div>}
              <div
                data-bv-badge
                style={{
                  marginTop: 3,
                  marginLeft: "auto",
                  width: 52,
                  background: C.head1,
                  color: "rgb(255,255,255)",
                  fontWeight: 700,
                  fontSize: 11,
                  padding: "0 4px",
                  textAlign: "center",
                }}
              >
                {md.badge}
              </div>
            </div>
          )}
          {info && axisFit.tracks != null && (
            <div style={{ ...lab(axisFit.tracks), lineHeight: 1.45 }}>
              <div>V: {info.video}</div>
              <div>A: {info.audio}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
