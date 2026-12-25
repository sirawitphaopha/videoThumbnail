/* หัวหน้า แถบตัวเลือก แถบซูม ปุ่มสไตล์
   แยกจาก GraphPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 4) เนื้อโค้ดยกมาทั้งก้อน */
import type { B1 } from "./graphCtx";
import { fileHead } from "./head/fileHead";
import { styleBits, zoomTools } from "./head/zoomTools";
import { ctlBits } from "./head/ctlBits";

export function headBits(pg: B1) {
  const h1 = { ...pg, ...fileHead(pg) };
  const { thumb, head } = h1;
  const h2 = { ...h1, ...zoomTools(h1) };
  const { seg, pickZoom, zoomBox, scroller } = h2;
  const h3 = { ...h2, ...styleBits(h2) };
  const { spekSw, styleTools } = h3;
  const h4 = { ...h3, ...ctlBits(h3) };
  const { ctl } = h4;
  return { thumb, head, seg, pickZoom, zoomBox, scroller, spekSw, styleTools, ctl };
}
