/* ปุ่มเมนูของบิตเรตแบบเดิม แผงเมนู และกล่องคำอธิบายข้างเมนู
   แยกจาก BvTop.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { dropStyle, sideStyle } from "../../lib/popupFit";
import { Phr } from "../../components/ui";
import BvMenuItems from "./BvMenuItems";
import { BV_MENU_W, C, DESC_IDLE } from "./classicParts";
import type { BvCtx } from "./bvCtx";

export default function BvMenu({ pg }: { pg: BvCtx }) {
  const { desc, menu, menuPanel, menuWrap, place, setDesc, setMenu, side } = pg;
  return (
    <div ref={menuWrap} style={{ position: "relative", flex: "none" }}>
      <button
        type="button"
        aria-label="เมนู Bitrate Viewer"
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((v) => !v)}
        data-bv-menu
        className="bv-btn"
        style={{
          width: 22,
          height: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 2,
          cursor: "pointer",
          padding: 0,
        }}
      >
        <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
          <rect x="1" y="6" width="2" height="5" fill={C.purpleLo} />
          <rect x="4" y="3" width="2" height="8" fill={C.pinkHi} />
          <rect x="7" y="5" width="2" height="6" fill={C.purpleLo} />
          <rect x="10" y="1" width="2" height="10" fill={C.over} />
        </svg>
      </button>
      {menu && (
        <div
          ref={menuPanel}
          role="menu"
          className="pop-in"
          data-bv-menupanel
          onMouseLeave={() => setDesc(null)}
          style={{
            position: "absolute",
            ...sideStyle(side, "left"),
            ...dropStyle(place),
            overflowY: "auto",
            zIndex: 40,
            width: BV_MENU_W,
            background: "rgb(250,250,250)",
            border: "1px solid rgb(150,150,150)",
            boxShadow: "2px 3px 8px rgba(0,0,0,.25)",
            padding: "3px 0",
            fontSize: 12.5,
          }}
        >
          <BvMenuItems pg={pg} />
        </div>
      )}
      {/* กล่องคำอธิบายข้างเมนูทางขวา ขอบบนตรงเมนู สูงคงที่ ชี้แถวไหนกล่องก็ไม่ยืด · เดิมวางท้ายเมนู เมนูสูงเกินจอจนต้องเลื่อน (เจอตอนตรวจ 13 พ.ย. 2569)
              เหตุผลที่กดไม่ได้ขึ้นก่อนคำอธิบาย */}
      {menu && (
        <div
          className={"bv-desc" + (desc ? "" : " idle")}
          aria-live="polite"
          data-bv-desc
          style={{
            left: BV_MENU_W + 6,
            ...(place.up ? { bottom: "calc(100% + 6px)" } : { top: "calc(100% + 6px)" }),
          }}
        >
          {desc ? (
            <>
              {desc.why && (
                <span className="why">
                  <Phr>{desc.why + "  "}</Phr>
                </span>
              )}
              <Phr>{desc.d}</Phr>
            </>
          ) : (
            DESC_IDLE
          )}
        </div>
      )}
    </div>
  );
}
