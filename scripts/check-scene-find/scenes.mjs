// รวมฉากทั้งหมดของ check-scene-find.mjs เปิดหน้าแบบเดียวกันและไล่ไอคอนของหน้าฉากท้ายทุกฉาก (แผน encode ชั้น 2.6)
import { NEED, opener } from "./kit.mjs";
import { indexScenes } from "./scenes-index.mjs";
import { lineScenes } from "./scenes-lines.mjs";
import { lookScenes } from "./scenes-look.mjs";
import { moreScenes } from "./scenes-more.mjs";
import { tagScenes } from "./scenes-tags.mjs";

/** ไล่ทั้งหน้าฉาก ปุ่มเปิดแผงกับของเดิมของหน้าด้วย · icons null คือฉากที่จบที่หน้าอื่น */
const icons = {
  root: "[data-scenepage]",
  need: `.sp-phead b, .sp-draft, .sp-hint, .sp-none, .sp-tag, .sp-note, ${NEED.split(", ").slice(2).join(", ")}`,
  skip: "[data-sp-strip], [data-sp-over], [data-sp-row]",
};
export const allScenes = [...lineScenes, ...indexScenes, ...tagScenes, ...moreScenes, ...lookScenes].map((s) => ({
  open: opener,
  icons,
  ...s,
}));
