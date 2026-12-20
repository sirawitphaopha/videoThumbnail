/* ดรอปดาวน์เลือกแทร็กภาพหรือเสียงของบิตเรตแบบเดิม ขึ้นเมื่อไฟล์มีมากกว่าหนึ่งแทร็ก (BUGS ข้อ 83)
   แยกจาก BvTop.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { dropStyle, sideStyle } from "../../lib/popupFit";
import { FONT, mi } from "./classicParts";
import type { BvCtx } from "./bvCtx";

export default function BvTrackPick({ pg }: { pg: BvCtx }) {
  const { info, modeSel, open, path, setTrkOpen, trkOpen, trkPanel, trkPlace, trkSide, trkWrap } = pg;
  if (!info || info.tracks.length < 2) return null;
  return (
    <div ref={trkWrap} style={{ position: "relative", flex: "none" }} data-bv-track>
      <button
        type="button"
        className="bv-btn"
        aria-haspopup="listbox"
        aria-expanded={trkOpen}
        onClick={() => setTrkOpen((v) => !v)}
        title="เลือกแทร็กที่จะดูบิตเรต ภาพหรือเสียง"
        style={{
          height: 22,
          padding: "0 8px",
          borderRadius: 2,
          fontFamily: FONT,
          fontSize: 12.5,
          color: "rgb(0,0,0)",
          display: "flex",
          alignItems: "center",
          gap: 6,
          whiteSpace: "nowrap",
        }}
      >
        {info.tracks.find((t) => t.id === info.track)?.label ?? "Stream"}
        <svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true">
          <path d="M0.5 0.5L4.5 5L8.5 0.5" fill="none" stroke="rgb(40,40,40)" strokeWidth="1.3" />
        </svg>
      </button>
      {trkOpen && (
        <div
          ref={trkPanel}
          role="listbox"
          className="pop-in"
          style={{
            position: "absolute",
            ...sideStyle(trkSide, "right"),
            ...dropStyle(trkPlace),
            overflowY: "auto",
            zIndex: 40,
            minWidth: "100%",
            background: "rgb(250,250,250)",
            border: "1px solid rgb(150,150,150)",
            boxShadow: "2px 3px 8px rgba(0,0,0,.25)",
            padding: "3px 0",
          }}
        >
          {info.tracks.map((t) => (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={info.track === t.id}
              className="bv-mi"
              style={mi()}
              data-bv-trackopt={t.id}
              onClick={() => {
                setTrkOpen(false);
                if (path && t.id !== info.track) void open(path, modeSel, false, t.id);
              }}
            >
              <span style={{ width: 16, flex: "none" }}>{info.track === t.id ? "✓" : ""}</span>
              <span style={{ flex: 1, textAlign: "left" }}>{t.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
