/* แถบควบคุมของตัวดูรูปเต็มจอ หมุน ซูม และเมนู ย้ายได้ 4 ด้าน · จางลงเมื่อไม่ได้ใช้ */
import { Maximize, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "../imageViewerIcons";
import type { ViewerState } from "./useViewerState";
import type { ViewerLook } from "./viewerLook";
import { C, stop } from "./viewerBase";
import { MovePick, RenderPick, ZoomPick } from "./ViewerBarMenus";
import type { ViewerZoom } from "./viewerZoom";

export function ViewerBar({ s, z, k }: { s: ViewerState; z: ViewerZoom; k: ViewerLook }) {
  const { setRot, scale, setBarHover, dismissPopups } = s;
  const { vertical, fit, zoomTo, zoomToPct, pct } = z;
  const { bar, barStyle, divider } = k;
  return (
    <div
      onClick={(e) => stop(e)}
      onMouseEnter={() => setBarHover(true)}
      onMouseLeave={() => setBarHover(false)}
      style={barStyle}
    >
      <button
        onClick={(e) => {
          stop(e);
          dismissPopups();
          setRot((r) => r - 90);
        }}
        title="หมุนซ้าย"
        className="ivw-btn"
        style={bar}
      >
        <RotateCcw size={16} />
      </button>
      <button
        onClick={(e) => {
          stop(e);
          dismissPopups();
          setRot((r) => r + 90);
        }}
        title="หมุนขวา"
        className="ivw-btn"
        style={bar}
      >
        <RotateCw size={16} />
      </button>
      <button onClick={fit} title="พอดีจอ (กด 0)" className="ivw-btn" style={bar}>
        <Maximize size={16} />
      </button>
      <button
        onClick={(e) => {
          stop(e);
          dismissPopups();
          zoomToPct(100);
        }}
        title="ขนาดจริง 1:1"
        className="ivw-btn"
        style={{ ...bar, width: "auto", padding: "0 10px", fontSize: "12px", fontWeight: 800 }}
      >
        1:1
      </button>
      <div style={divider} />
      <button
        onClick={(e) => {
          stop(e);
          dismissPopups();
          zoomTo(scale * 0.8);
        }}
        title="ย่อ (−)"
        className="ivw-btn"
        style={bar}
      >
        <ZoomOut size={16} />
      </button>
      {/* แถบตั้งไม่มีที่ให้สไลเดอร์ ใช้ปุ่มขยายย่อกับเมนูเลือก % แทน */}
      {!vertical && (
        <input
          type="range"
          min={10}
          max={4000}
          step={1}
          value={Math.min(4000, Math.max(10, pct))}
          onChange={(e) => {
            stop(e);
            dismissPopups();
            zoomToPct(Number(e.target.value));
          }}
          onMouseDown={(e) => stop(e)}
          title="เลื่อนปรับขนาด"
          style={{ width: "130px", accentColor: C.bar, cursor: "pointer" }}
        />
      )}
      <button
        onClick={(e) => {
          stop(e);
          dismissPopups();
          zoomTo(scale * 1.25);
        }}
        title="ขยาย (+)"
        className="ivw-btn"
        style={bar}
      >
        <ZoomIn size={16} />
      </button>
      <div style={divider} />
      <ZoomPick s={s} z={z} k={k} />
      <div style={divider} />
      <RenderPick s={s} z={z} k={k} />
      <div style={divider} />
      <MovePick s={s} z={z} k={k} />
    </div>
  );
}
