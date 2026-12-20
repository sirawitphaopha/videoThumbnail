/* แผงข้อมูลรูปของตัวดูรูปเต็มจอ สไลด์เข้าจากขวา */
import { Info, List, X } from "../imageViewerIcons";
import type { ViewerState } from "./useViewerState";
import type { ViewerLook } from "./viewerLook";
import { C, stop, type ImageInfo } from "./viewerBase";

export function ViewerInfo({
  s,
  rows,
  info,
  infoAction,
}: {
  s: ViewerState;
  rows: ViewerLook["rows"];
  info?: ImageInfo | null;
  infoAction?: () => void;
}) {
  const { showInfo, setShowInfo } = s;
  return (
    <div
      onClick={(e) => stop(e)}
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        width: "312px",
        background: "var(--win)",
        boxShadow: "-12px 0 40px rgba(0,0,0,0.35)",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        zIndex: 9,
        transform: showInfo ? "translateX(0)" : "translateX(106%)",
        transition: "transform 0.34s cubic-bezier(0.16,1,0.3,1)",
        pointerEvents: showInfo ? "auto" : "none",
      }}
    >
      <div
        style={{
          background: C.main,
          padding: "18px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        <p
          style={{
            fontSize: "15px",
            fontWeight: 700,
            margin: 0,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <Info size={16} />
          ข้อมูลรูป
        </p>
        <button
          onClick={(e) => {
            stop(e);
            setShowInfo(false);
          }}
          title="ปิด"
          style={{
            width: "30px",
            height: "30px",
            borderRadius: "8px",
            background: "rgba(255,255,255,0.22)",
            color: "#fff",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={16} />
        </button>
      </div>
      <div style={{ padding: "6px 20px 20px" }}>
        {info && (info.noteEditable || info.note) && <InfoNote s={s} info={info} />}
        {rows.map(([k, v]) => (
          <div key={k} style={{ padding: "11px 0", borderBottom: "1px solid var(--line)" }}>
            <p
              style={{
                fontSize: "10px",
                color: "var(--txt3)",
                margin: "0 0 3px",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              {k}
            </p>
            <p style={{ fontSize: "13px", color: C.deep, fontWeight: 600, margin: 0, wordBreak: "break-all" }}>{v}</p>
          </div>
        ))}
        {infoAction && (
          <button
            onClick={(e) => {
              stop(e);
              infoAction();
            }}
            style={{
              width: "100%",
              marginTop: "16px",
              padding: "11px",
              borderRadius: "10px",
              background: C.main,
              color: "#fff",
              border: "none",
              fontWeight: 700,
              fontSize: "13px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
            }}
          >
            <List size={16} />
            ดูรายละเอียดเต็ม
          </button>
        )}
      </div>
    </div>
  );
}

/** คำอธิบายรูป คลิกพิมพ์ได้เลย */
function InfoNote({ s, info }: { s: ViewerState; info: ImageInfo }) {
  const { noteEditing, setNoteEditing, noteVal, setNoteVal, noteSaving, setNoteSaving } = s;
  return (
    <div style={{ padding: "11px 0", borderBottom: "1px solid var(--line)" }}>
      <p
        style={{
          fontSize: "10px",
          color: "var(--txt3)",
          margin: "0 0 4px",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
        }}
      >
        คำอธิบาย
      </p>
      {noteEditing ? (
        <div>
          <textarea
            value={noteVal}
            onChange={(e) => setNoteVal(e.target.value)}
            autoFocus
            rows={3}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "8px",
              border: `1px solid ${C.soft}`,
              fontSize: "13px",
              color: C.deep,
              boxSizing: "border-box",
              resize: "vertical",
              fontFamily: "inherit",
              outline: "none",
            }}
          />
          <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
            <button
              disabled={noteSaving}
              onClick={async () => {
                setNoteSaving(true);
                try {
                  await info.onSaveNote?.(noteVal);
                  setNoteEditing(false);
                } catch {
                  /* แผงข้อมูลในโปรแกรมนี้ไม่ได้เปิดแก้คำอธิบาย */
                }
                setNoteSaving(false);
              }}
              style={{
                flex: 1,
                padding: "7px",
                borderRadius: "8px",
                background: C.main,
                color: "#fff",
                border: "none",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {noteSaving ? "กำลังบันทึก..." : "บันทึก"}
            </button>
            <button
              disabled={noteSaving}
              onClick={() => setNoteEditing(false)}
              style={{
                flex: 1,
                padding: "7px",
                borderRadius: "8px",
                background: "#f3f4f6",
                color: "#4b5563",
                border: "none",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <p
          onClick={() => {
            if (info.noteEditable) {
              setNoteVal(info.note || "");
              setNoteEditing(true);
            }
          }}
          style={{
            fontSize: "13px",
            fontWeight: 600,
            margin: 0,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            color: info.note ? C.deep : "#9ca3af",
            cursor: info.noteEditable ? "text" : "default",
          }}
        >
          {info.note || (info.noteEditable ? "คลิกเพื่อเพิ่มคำอธิบาย" : "—")}
        </p>
      )}
    </div>
  );
}
