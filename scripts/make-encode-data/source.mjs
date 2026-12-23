// อ่านต้นทาง docs/research/encode/data กับตารางที่ใช้ร่วมกันของตัวสร้างข้อมูลระบบ encode (BUGS ข้อ 1068)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const SRC_DIR = join(ROOT, "docs/research/encode/data");
export const OUT_DIR = join(ROOT, "src/lib/encode/data");

/** ตัวเข้ารหัสซีพียูที่มีไฟล์ค่าของตัวเอง · ค่าของการ์ดจออยู่ gpu.json ไฟล์เดียวทั้งสามยี่ห้อ */
export const CPU = ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc"];

export const source = (name) => JSON.parse(readFileSync(join(SRC_DIR, `${name}.json`), "utf8"));

/** ค่าตั้งต้นแบบที่ส่งให้ตัวเข้ารหัส · ต้นทางเขียนแบบคนอ่าน เช่น "เปิด" "0 อัตโนมัติ" */
export function defaultValue(item) {
  const first = item.default.split(" ")[0];
  return { เปิด: "1", ปิด: "0" }[first] ?? first;
}

/** บนจอห้ามใช้จุดกลางคั่นวลี (docs/claude/design-text-ui.md) ต้นทางเขียนแบบเอกสารจึงเปลี่ยนเป็นคำเชื่อมตรงนี้ */
export const screenText = (text) => text.replace(/^(คนละสเกล[^·]*) · /, "$1 โดย ").replaceAll(" · ", " ส่วน ");
