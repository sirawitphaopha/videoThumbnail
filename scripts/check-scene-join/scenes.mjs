// รวมฉากทั้งหมดของ check-scene-join.mjs เปิดหน้าแบบเดียวกันและไล่ไอคอนของหน้าฉากท้ายทุกฉาก (แผน encode ชั้น 2.5)
import { opener } from "./kit.mjs";
import { cutScenes } from "./scenes-cut.mjs";
import { fineScenes } from "./scenes-fine.mjs";
import { joinScenes } from "./scenes-join.mjs";
import { listScenes } from "./scenes-list.mjs";
import { lookScenes } from "./scenes-look.mjs";
import { moreScenes } from "./scenes-more.mjs";

/** หน้าต่างกับแผงไล่ไอคอนในฉากหน้าตาแล้ว ท้ายฉากไล่ของที่เหลือบนหน้าจอ · บางฉากจบที่หน้า encode หรือชั้นไฟล์ที่แปลง */
const icons = {
  root: "[data-scenepage]",
  need: ".sp-phead b, .sp-draft, .sp-hint, .sp-none, .sp-tag, .sp-note, [data-sc-skip], [data-sc-why], [data-sc-early]",
  skip: "[data-sp-strip], [data-sp-over], [data-sp-row]",
};
export const allScenes = [...cutScenes, ...joinScenes, ...listScenes, ...lookScenes, ...moreScenes, ...fineScenes].map(
  (s) => ({
    open: opener,
    icons,
    ...s,
  }),
);
