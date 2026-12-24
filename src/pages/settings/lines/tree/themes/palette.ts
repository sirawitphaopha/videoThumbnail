/* สีไอคอนตามชนิดไฟล์ ใช้ร่วมกันหลายธีมของผังไฟล์ (แยกจาก treeThemes.ts ที่ยาวเกินเกณฑ์ BUGS ข้อ 1181) */
export const pal = (
  tsx: string,
  css: string,
  rs: string,
  ts: string,
  script: string,
  data: string,
  doc: string,
  img: string,
) => ({
  tsx,
  css,
  rs,
  ts,
  script,
  data,
  doc,
  img,
});
/** สีไอคอนแบบชุดไอคอนของตัวเขียนโค้ด ใช้กับพื้นเข้ม */
export const SETI = pal("#29d3ea", "#6ea8fe", "#e8a27c", "#4a9ff5", "#eab308", "#d29922", "#9aa4ae", "#a074c4");
