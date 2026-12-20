/* ครอปละเอียดระดับจุดภาพ ใช้ร่วมกันทุกหน้าที่ครอปรูป เปิดจากหน้าต่างครอปหรือจากการ์ดรูปของหน้าใส่โปสเตอร์ (BUGS ข้อ 887.3 889.1)
   ทำรูปเสร็จแล้วส่งผลแบบเดียวกับปุ่มใช้รูปนี้ของหน้าต่างครอป หน้าเจ้าของไม่ต้องรู้ว่ามาจากทางไหน */
import { posterApi, thumbUrl, type CropTarget, type Geometry, type PosterInfo } from "../../lib/api";
import AdultCropEditor from "../../pages/settings/AdultCropEditor";
import { useToast } from "../Toasts";
import type { CropChoice } from "./cropCalc";

export type FineStart = Pick<CropChoice, "geo" | "format" | "quality">;

/** ครอปไว้แล้วเริ่มจากกรอบนั้น ใช้ทั้งรูปหรือเติมขอบเริ่มจากทั้งรูป */
const frameOf = (g: Geometry) => (g.mode === "crop" || g.mode === "free" ? g : { ...g, x: 0, y: 0, w: 1, h: 1 });

export default function CropFine(p: {
  info: PosterInfo;
  start: FineStart;
  target?: CropTarget;
  /** กรอบที่เปิดมาคือของที่ใช้อยู่แล้ว ต้องขยับก่อนถึงกดใช้ได้ */ used?: boolean;
  onReady?: () => void;
  onClose: () => void;
  onUse: (c: CropChoice) => void | Promise<void>;
}) {
  const toast = useToast();
  const { info, start } = p;
  const at = frameOf(start.geo);
  return (
    <AdultCropEditor
      code={info.name}
      src={[info.path, info.preview].flatMap((f) => thumbUrl(f) ?? [])}
      path={info.width > info.height ? info.path : null}
      x={at.x}
      w={at.w}
      y={at.y}
      h={at.h}
      turn={start.geo}
      fresh={!p.used}
      saveLabel="ใช้กรอบนี้"
      onReady={p.onReady}
      onClose={p.onClose}
      onSave={async (x, w, y, h) => {
        const geo: Geometry = { ...start.geo, mode: "free", x, y, w, h };
        try {
          const render = await posterApi.render(geo, start.format, start.quality, { choose: true, target: p.target });
          await p.onUse({ geo, format: start.format, quality: start.quality, render });
          return true;
        } catch (e) {
          toast({ kind: "bad", title: "ใช้กรอบนี้ไม่สำเร็จ", detail: `${String(e)} กรอบที่ลากไว้ยังอยู่` });
          return false;
        }
      }}
    />
  );
}
