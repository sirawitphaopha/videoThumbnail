/* ตัวดูรูปเต็มจอ ซูม ลาก หมุน มินิแมป แผงข้อมูลรูป (พี่กันสั่ง 8 พ.ย. 2569 "เเล้วปุ่มขยายดูแบบเต็มจอล่ะ")
   ยกจากของกลาง สกิล image-viewer · ต้นฉบับ TB Dashboard AvatarLightbox ผ่านตัวที่ปรับแล้วของ HCV Tracker · ตรรกะซูมกับลากไม่แก้
   ปรับเข้าโปรแกรมนี้ 4 อย่าง ไอคอนวาดในไฟล์ · สีใช้ตัวแปรของโปรแกรม · เอาส่วนที่คุยกับเซิร์ฟเวอร์ออก รูปอยู่ในเครื่อง · Esc ผ่าน useEscClose ปิดเฉพาะชั้นบนสุด
   โค้ดแบ่งไว้ที่ viewer/ (BUGS ข้อ 850) ค่าที่จำ useViewerState · ซูมกับลาก viewerZoom · คีย์ลัด useViewerKeys · หน้าตา viewerLook · ส่วนที่เห็น ViewerTop ViewerInfo ViewerBar */
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "./imageViewerIcons";
import { useViewerKeys } from "./viewer/useViewerKeys";
import { useViewerState } from "./viewer/useViewerState";
import { C, fistCur, handCur, stop, type ViewerProps } from "./viewer/viewerBase";
import { ViewerBar } from "./viewer/ViewerBar";
import { ViewerInfo } from "./viewer/ViewerInfo";
import { viewerLook } from "./viewer/viewerLook";
import { ViewerMap, ViewerTop } from "./viewer/ViewerTop";
import { viewerZoom } from "./viewer/viewerZoom";

export type { ImageInfo, MenuAction } from "./viewer/viewerBase";

export default function ImageViewer(p: ViewerProps) {
  const { thumb, info, hasPrev, hasNext, onPrev, onNext, menuActions, infoAction } = p;
  const s = useViewerState(p);
  const z = viewerZoom(s);
  useViewerKeys(s, z, p);
  const k = viewerLook(s, z, p);
  const { open, dragging, imgRendering, curSrc, fullLoaded, setFullLoaded, setDim, imgRef, doClose } = s;
  const { onWheel, onMouseDown, onMouseMove, endDrag, onDblClick, onTouchStart, onTouchMove, onTouchEnd } = z;
  const { startT, liveT, imgTrans, imgBase } = k;

  return createPortal(
    <div
      onMouseMove={onMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--z-viewer)",
        background: `rgba(10,8,10,${open ? 0.95 : 0})`,
        transition: "background 0.32s ease",
        overflow: "hidden",
      }}
    >
      {/* คลิกพื้นหลัง = ปิด */}
      <div onClick={doClose} style={{ position: "absolute", inset: 0, cursor: "zoom-out" }} />

      {/* แถบโหลดด้านบน ระหว่างรอรูปเต็ม */}
      {!fullLoaded && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            height: "3px",
            background: "rgba(255,255,255,0.08)",
            overflow: "hidden",
            zIndex: 6,
          }}
        >
          <div
            className="ivw-bar"
            style={{ height: "100%", background: `linear-gradient(90deg,${C.main},${C.soft})` }}
          />
        </div>
      )}

      {/* รูปย่อ (เบลอ) เป็นตัวแทนระหว่างรอรูปเต็ม → กดแล้วเห็นภาพทันที */}
      {thumb && !fullLoaded && (
        <img
          src={thumb}
          alt=""
          draggable={false}
          style={{
            ...imgBase,
            transform: open ? liveT : startT,
            opacity: open ? 1 : 0,
            transition: "transform 0.42s cubic-bezier(0.16,1,0.3,1), opacity 0.35s ease",
            filter: "blur(8px)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* รูปเต็ม */}
      <img
        ref={imgRef}
        src={curSrc || undefined}
        alt=""
        draggable={false}
        onLoad={(e) => {
          const t = e.currentTarget;
          const nw = t.naturalWidth || t.offsetWidth || 0,
            nh = t.naturalHeight || t.offsetHeight || 0;
          setDim(nw > 0 && nh > 0 ? { w: nw, h: nh } : null);
          setFullLoaded(true);
        }}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onClick={(e) => stop(e)}
        onDoubleClick={onDblClick}
        onContextMenu={(e) => e.preventDefault()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{
          ...imgBase,
          transform: open ? liveT : startT,
          opacity: open && (fullLoaded || !thumb) ? 1 : 0,
          transition: imgTrans,
          imageRendering: imgRendering,
          touchAction: "none",
          cursor: dragging ? fistCur : handCur,
        }}
      />

      {k.showMap && <ViewerMap s={s} k={k} thumb={thumb} />}

      {/* ลูกศรเลื่อนรูป */}
      {hasPrev && (
        <button
          onClick={(e) => {
            stop(e);
            onPrev?.();
          }}
          title="ก่อนหน้า (←)"
          style={{
            position: "fixed",
            top: "50%",
            left: "16px",
            transform: "translateY(-50%)",
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "rgba(17,24,39,0.7)",
            color: "#fff",
            border: "none",
            cursor: "pointer",
            opacity: open ? 1 : 0,
            transition: "opacity 0.3s",
            zIndex: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ChevronLeft size={20} />
        </button>
      )}
      {hasNext && (
        <button
          onClick={(e) => {
            stop(e);
            onNext?.();
          }}
          title="ถัดไป (→)"
          style={{
            position: "fixed",
            top: "50%",
            right: "16px",
            transform: "translateY(-50%)",
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "rgba(17,24,39,0.7)",
            color: "#fff",
            border: "none",
            cursor: "pointer",
            opacity: open ? 1 : 0,
            transition: "opacity 0.3s",
            zIndex: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ChevronRight size={20} />
        </button>
      )}

      <ViewerTop s={s} bar={k.bar} menuActions={menuActions} />
      <ViewerInfo s={s} rows={k.rows} info={info} infoAction={infoAction} />
      <ViewerBar s={s} z={z} k={k} />
    </div>,
    document.body,
  );
}
