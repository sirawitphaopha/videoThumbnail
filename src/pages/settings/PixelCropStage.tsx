/* ตัวครอประดับจุดภาพทั้งก้อน ภาพใหญ่ซ้าย แผงขวา · วางในหน้าครอปละเอียดกับหน้าต่างตั้งค่าปก (BUGS ข้อ 741) */
import type { ReactNode } from "react";
import PixelCropSide from "./PixelCropSide";
import type { PixelCrop } from "./usePixelCrop";
import { usePixelInput } from "./usePixelInput";

export default function PixelCropStage(p: {
  crop: PixelCrop;
  /** ไฟล์รูป ใส่แล้วแผงขวามีตัวช่วยหาสัน · รูปที่หมุนไว้ไม่ใส่ ตำแหน่งไม่ตรงกับไฟล์ */ path?: string | null;
  /** ข้อความขวาของบรรทัดใต้ภาพ */ note?: string;
  onOpenResult?: () => void;
  /** ของใต้ภาพใหญ่ แผงขวายาวเต็มความสูงข้าง ๆ */ children?: ReactNode;
}) {
  const on = usePixelInput(p.crop);
  return (
    <div className="pxc" data-pxc>
      <div className="pxc-main">
        <div className="pxc-viewer" ref={p.crop.viewerRef}>
          <canvas ref={p.crop.canvasRef} data-pxc-canvas onContextMenu={(e) => e.preventDefault()} {...on} />
        </div>
        <div className="pxc-hud">
          <span ref={p.crop.hudRef} data-pxc-hud />
          {p.note && <span className="pxc-note">{p.note}</span>}
        </div>
        {p.children}
      </div>
      <PixelCropSide crop={p.crop} path={p.path} onOpenResult={p.onOpenResult} />
    </div>
  );
}
