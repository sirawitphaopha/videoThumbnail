/* มุมขวาบนของตัวดูรูปเต็มจอ ป้ายวิธีใช้ เมนูเพิ่มเติม ปุ่มข้อมูล ปุ่มปิด แผงวิธีใช้ มินิแมป */
import { HelpCircle, Info, Keyboard, MoreVertical, X } from "../imageViewerIcons";
import type { ViewerState } from "./useViewerState";
import type { ViewerLook } from "./viewerLook";
import { C, panelW, stop, type MenuAction } from "./viewerBase";

export function ViewerTop({
  s,
  bar,
  menuActions,
}: {
  s: ViewerState;
  bar: ViewerLook["bar"];
  menuActions?: MenuAction[];
}) {
  const {
    open,
    hintVisible,
    actionMenu,
    setActionMenu,
    showHelp,
    showInfo,
    setShowInfo,
    toggleMenu,
    dismissPopups,
    doClose,
  } = s;
  return (
    <>
      {/* ป้ายบอกวิธีใช้ (จางหายเองใน 4 วินาที) */}
      <div
        style={{
          position: "fixed",
          top: "18px",
          left: "50%",
          transform: "translateX(-50%)",
          background: "rgba(17,24,39,0.82)",
          color: "#e5e7eb",
          fontSize: "12px",
          padding: "7px 14px",
          borderRadius: "999px",
          opacity: open && hintVisible ? 1 : 0,
          transition: "opacity 0.4s",
          pointerEvents: "none",
          zIndex: 8,
          whiteSpace: "nowrap",
          maxWidth: "92vw",
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
      >
        <Info size={14} style={{ color: C.soft }} />
        เลื่อนล้อเมาส์เพื่อซูม ดับเบิลคลิกเพื่อซูมเข้าออก ลากเพื่อเลื่อนรูป และกดปุ่มเครื่องหมายคำถามเพื่อดูวิธีใช้ทั้งหมด
      </div>

      {/* มุมขวาบน */}
      <div
        style={{
          position: "fixed",
          top: "18px",
          right: "18px",
          display: "flex",
          gap: "6px",
          opacity: open ? 1 : 0,
          transition: "opacity 0.3s",
          zIndex: 8,
          background: "rgba(17,24,39,0.6)",
          backdropFilter: "blur(6px)",
          borderRadius: "14px",
          padding: "5px",
          boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
        }}
      >
        {menuActions && menuActions.length > 0 && (
          <div style={{ position: "relative" }}>
            <button
              onClick={(e) => {
                stop(e);
                toggleMenu("action");
              }}
              title="เพิ่มเติม"
              className="ivw-btn"
              style={{ ...bar, background: actionMenu ? C.main : "rgba(255,255,255,0.12)" }}
            >
              <MoreVertical size={16} />
            </button>
            {actionMenu && (
              <div
                onClick={(e) => stop(e)}
                style={{
                  position: "absolute",
                  top: "48px",
                  right: 0,
                  background: C.panel,
                  borderRadius: "12px",
                  padding: "6px",
                  boxShadow: "0 12px 30px rgba(0,0,0,0.5)",
                  minWidth: "190px",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {menuActions.map((a, i) => (
                  <button
                    key={i}
                    onClick={(e) => {
                      stop(e);
                      setActionMenu(false);
                      a.onClick?.();
                    }}
                    style={{
                      background: "transparent",
                      color: a.danger ? "#fca5a5" : "#e5e7eb",
                      border: "none",
                      padding: "9px 12px",
                      borderRadius: "7px",
                      cursor: "pointer",
                      fontSize: "13px",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    {a.icon}
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button
          onClick={(e) => {
            stop(e);
            toggleMenu("help");
          }}
          title="วิธีใช้ / คีย์ลัด"
          className="ivw-btn"
          style={{ ...bar, background: showHelp ? C.main : "rgba(255,255,255,0.12)" }}
        >
          <HelpCircle size={16} />
        </button>
        <button
          onClick={(e) => {
            stop(e);
            dismissPopups();
            setShowInfo((v) => !v);
          }}
          title="ข้อมูลรูป"
          className="ivw-btn"
          style={{ ...bar, background: showInfo ? C.main : "rgba(255,255,255,0.12)" }}
        >
          <Info size={16} />
        </button>
        <button onClick={doClose} title="ปิด (Esc)" className="ivw-btn" style={bar}>
          <X size={16} />
        </button>
      </div>

      {showHelp && <HelpPanel />}
    </>
  );
}

/** แผงวิธีใช้ / คีย์ลัด */
function HelpPanel() {
  return (
    <div
      onClick={(e) => stop(e)}
      style={{
        position: "fixed",
        top: "70px",
        right: "18px",
        width: "264px",
        background: "rgba(17,24,39,0.97)",
        borderRadius: "14px",
        padding: "14px 16px",
        boxShadow: "0 16px 40px rgba(0,0,0,0.5)",
        zIndex: 9,
        color: "#e5e7eb",
      }}
    >
      <p
        style={{
          margin: "0 0 8px",
          fontWeight: 700,
          fontSize: "13px",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
      >
        <Keyboard size={14} style={{ color: C.soft }} />
        วิธีใช้ / คีย์ลัด
      </p>
      {(
        [
          ["เลื่อนล้อเมาส์", "ซูมเข้าออกตามจุดเมาส์"],
          ["ดับเบิลคลิก", "ซูมเข้าออกที่จุดนั้น"],
          ["ลากเมาส์", "เลื่อนรูป"],
          ["สองนิ้ว", "ซูม (จอสัมผัส)"],
          ["+ / −", "ซูมเข้า / ออก"],
          ["0", "พอดีหน้าจอ"],
          ["← / →", "รูปก่อนหน้า / ถัดไป"],
          ["Esc", "ปิด"],
        ] as const
      ).map(([k, v]) => (
        <div
          key={k}
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "10px",
            padding: "4px 0",
            fontSize: "12px",
          }}
        >
          <span style={{ color: C.soft, fontWeight: 700, flexShrink: 0 }}>{k}</span>
          <span style={{ color: "#cbd5e1", textAlign: "right" }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

/** มินิแมป รูปย่อมุมจอกับกรอบบอกว่ากำลังส่องส่วนไหน */
export function ViewerMap({ s, k, thumb }: { s: ViewerState; k: ViewerLook; thumb?: string }) {
  const { open, showInfo, curSrc } = s;
  const { mmW, mmH, rectL, rectT, rectW, rectH } = k;
  return (
    <div
      style={{
        position: "fixed",
        top: "78px",
        right: (showInfo ? panelW + 18 : 18) + "px",
        width: mmW + "px",
        height: mmH + "px",
        borderRadius: "6px",
        overflow: "hidden",
        boxShadow: "0 6px 20px rgba(0,0,0,0.5)",
        border: "2px solid rgba(255,255,255,0.5)",
        opacity: open ? 1 : 0,
        transition: "opacity 0.3s, right 0.34s cubic-bezier(0.16,1,0.3,1)",
        zIndex: 8,
        background: "#0b0f19",
        pointerEvents: "none",
      }}
    >
      <img src={thumb || curSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.85 }} />
      <div
        style={{
          position: "absolute",
          left: rectL + "px",
          top: rectT + "px",
          width: rectW + "px",
          height: rectH + "px",
          border: `2px solid ${C.bar}`,
          background: "rgba(224,122,159,0.22)",
          boxSizing: "border-box",
        }}
      />
    </div>
  );
}
