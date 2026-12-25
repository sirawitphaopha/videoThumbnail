/* จับลาก PSD ของทุกไฟล์ บันทึกรูป เล่น หัวหน้า แถบตัวเลือก และแผงซ้าย
   แยกจาก CompareView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import type { K0 } from "./cmpCtx";
import { useCmpGrab, useCmpPsd, useCmpSave } from "./cmp/useCmpTools";
import { cmpChip, cmpHead } from "./cmp/cmpHead";
import { cmpPanel } from "./cmp/cmpPanel";

export function useCmpView(pg: K0) {
  const c1 = { ...pg, ...useCmpGrab(pg) };
  const { cmpGrab } = c1;
  const c2 = { ...c1, ...useCmpPsd(c1) };
  const { psdT, psdKey } = c2;
  const c3 = { ...c2, ...useCmpSave(c2) };
  const { saving, hiC, saveImage, playFrom, play } = c3;
  const c3b = { ...c3, ...cmpChip(c3) };

  const c4 = { ...c3b, ...cmpHead(c3b) };
  const { head, ctl } = c4;
  const c5 = { ...c4, ...cmpPanel(c4) };
  const { panel } = c5;

  return { cmpGrab, psdT, psdKey, saving, hiC, saveImage, playFrom, play, head, ctl, panel };
}
