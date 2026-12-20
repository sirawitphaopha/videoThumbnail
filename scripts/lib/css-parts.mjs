// สไตล์ที่แบ่งเป็นหลายไฟล์ อ่านต่อกันตามลำดับใน app.css แล้วยุบเป็นบรรทัดเดียว ตัวจัดบรรทัดเปลี่ยนรูปแล้วข้อตรวจไม่แดงเอง (BUGS ข้อ 840.1)
import { readFileSync } from "node:fs";
const read = (n) => readFileSync(new URL(`../../src/styles/app/${n}.css`, import.meta.url), "utf8");
/** คลังหนังผู้ใหญ่ ชั้นวาง หน้านักแสดง ประวัตินักแสดง */
export const javCss = () => ["jav-shelf", "jav-actress", "jav-profile"].map(read).join("\n").replace(/\s+/g, " ");
