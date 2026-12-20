/* หน้าตาที่คิดจากค่าปัจจุบันของตัวดูรูปเต็มจอ ตำแหน่งรูป แถบควบคุม มินิแมป และแถวข้อมูล · ไม่มี hook */
import type { CSSProperties, ReactNode } from "react";
import type { ViewerState } from "./useViewerState";
import { C, type ViewerProps } from "./viewerBase";
import type { ViewerZoom } from "./viewerZoom";

export function viewerLook(s: ViewerState, z: ViewerZoom, { originRect, info }: ViewerProps) {
  const { open, settled, scale, tx, ty, rot, dragging, zoomMenu, renderMenu, dim, bytes, barPos, barMenu, barHover } =
    s;
  const { vertical, usableW, availH, cx, cy, maxW, maxH, baseSize, pct } = z;
  // เปิด: ขยายจากตำแหน่งรูปย่อที่กด
  let sx = 0,
    sy = 0,
    ss = 0.2;
  if (originRect) {
    sx = originRect.left + originRect.width / 2 - cx;
    sy = originRect.top + originRect.height / 2 - cy;
    ss = Math.max(0.12, Math.min(0.5, originRect.width / 520));
  }
  const startT = `translate(-50%,-50%) translate(${sx}px,${sy}px) scale(${ss}) rotate(0deg)`;
  const liveT = `translate(-50%,-50%) translate(${tx}px,${ty}px) scale(${scale}) rotate(${rot}deg)`;
  const imgTrans =
    (dragging
      ? "opacity 0.3s ease"
      : settled
        ? "transform 0.18s ease-out, opacity 0.3s ease"
        : "transform 0.42s cubic-bezier(0.16,1,0.3,1), opacity 0.35s ease") + ", left 0.34s cubic-bezier(0.16,1,0.3,1)";
  const imgBase: CSSProperties = {
    position: "absolute",
    top: cy + "px",
    left: cx + "px",
    maxWidth: maxW + "px",
    maxHeight: maxH + "px",
    objectFit: "contain",
    userSelect: "none",
    boxShadow: "0 25px 80px rgba(0,0,0,0.6)",
  };
  const bar: CSSProperties = {
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    background: "rgba(255,255,255,0.12)",
    color: "#fff",
    border: "none",
    cursor: "pointer",
    fontSize: "15px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };
  const barStyle: CSSProperties = {
    position: "fixed",
    display: "flex",
    flexDirection: vertical ? "column" : "row",
    alignItems: "center",
    gap: "7px",
    background: C.panel,
    backdropFilter: "blur(8px)",
    border: "1px solid rgba(255,214,226,0.18)",
    borderRadius: "14px",
    padding: vertical ? "12px 8px" : "8px 12px",
    // จางลงเมื่อไม่ได้ใช้ ชี้เมื่อไรก็ชัดเต็ม · เมนูเปิดค้างอยู่ก็ต้องชัดด้วย
    opacity: open ? (barHover || barMenu || zoomMenu || renderMenu ? 1 : 0.45) : 0,
    transition: "opacity 0.25s ease",
    boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
    zIndex: 8,
    ...(barPos === "bottom"
      ? { bottom: "22px", left: "50%", transform: "translateX(-50%)" }
      : barPos === "top"
        ? { top: "22px", left: "50%", transform: "translateX(-50%)" }
        : barPos === "left"
          ? { left: "18px", top: "50%", transform: "translateY(-50%)" }
          : { right: "18px", top: "50%", transform: "translateY(-50%)" }),
  };
  // เส้นคั่นต้องหมุนตามทิศของแถบ ไม่งั้นแนวตั้งจะได้เส้นตั้งซ้อนกัน
  const divider: CSSProperties = vertical
    ? { height: "1px", width: "24px", background: "rgba(255,255,255,0.15)" }
    : { width: "1px", height: "24px", background: "rgba(255,255,255,0.15)" };
  // เมนูเลือกด้าน ต้องเด้งไปทางที่มีที่ว่าง ไม่งั้นโผล่นอกจอ
  const menuAnchor: CSSProperties = vertical
    ? barPos === "left"
      ? { left: "48px", top: 0 }
      : { right: "48px", top: 0 }
    : barPos === "top"
      ? { top: "48px", right: 0 }
      : { bottom: "48px", right: 0 };

  const fmtBytes = (b: number | null) =>
    b == null
      ? "—"
      : b < 1024
        ? b + " B"
        : b < 1048576
          ? (b / 1024).toFixed(1) + " KB"
          : (b / 1048576).toFixed(2) + " MB";

  // ── มินิแมป: รูปย่อมุมจอ + กรอบบอกว่ากำลังส่องส่วนไหน (โผล่เมื่อรูปใหญ่เกินพื้นที่) ──
  const _b = baseSize();
  const dispW = _b.w * scale,
    dispH = _b.h * scale;
  const showMap = !!dim && (dispW > usableW + 4 || dispH > availH + 4);
  let mmW = 130,
    mmH = 130;
  if (dim) {
    const ar = dim.w / dim.h;
    if (ar >= 1) mmH = Math.round(130 / ar);
    else mmW = Math.round(130 * ar);
  }
  const fracW = Math.min(1, usableW / dispW),
    fracH = Math.min(1, availH / dispH);
  const rectW = mmW * fracW,
    rectH = mmH * fracH;
  const rectL = Math.max(0, Math.min(mmW - rectW, mmW / 2 + (-tx / dispW) * mmW - rectW / 2));
  const rectT = Math.max(0, Math.min(mmH - rectH, mmH / 2 + (-ty / dispH) * mmH - rectH / 2));

  const rows: Array<[string, ReactNode]> = [
    ["ชื่อไฟล์", info?.name || "—"],
    ["ขนาดภาพ", dim ? `${dim.w} × ${dim.h} px` : "—"],
    ...(info?.origDimText ? [["ขนาดภาพต้นฉบับ", info.origDimText] as [string, ReactNode]] : []),
    ...(info?.origText ? [["ไฟล์ต้นฉบับ", info.origText] as [string, ReactNode]] : []),
    ["ขนาดไฟล์", fmtBytes(bytes)],
    ...(info?.reducePct != null ? [["บีบลดลง", info.reducePct + "%"] as [string, ReactNode]] : []),
    ["ฟอร์แมต", info?.format || "—"],
    ["ซูมปัจจุบัน", pct + "%"],
    ["หมุน", (rot % 360) + "°"],
    ...(info?.uploader ? [["อัปโหลดโดย", info.uploader] as [string, ReactNode]] : []),
    ...(info?.device ? [["อัปโหลดจากอุปกรณ์", info.device] as [string, ReactNode]] : []),
    ...(info?.updatedAt
      ? [["อัปเดตล่าสุด", new Date(info.updatedAt).toLocaleString("th-TH")] as [string, ReactNode]]
      : []),
    ...(info?.storage ? [["โฟลเดอร์", info.storage] as [string, ReactNode]] : []),
    ...(info?.hashes ? Object.entries(info.hashes).map(([k, v]) => [k, v || "—"] as [string, ReactNode]) : []),
  ];
  return {
    startT,
    liveT,
    imgTrans,
    imgBase,
    bar,
    barStyle,
    divider,
    menuAnchor,
    showMap,
    mmW,
    mmH,
    rectW,
    rectH,
    rectL,
    rectT,
    rows,
  };
}

export type ViewerLook = ReturnType<typeof viewerLook>;
