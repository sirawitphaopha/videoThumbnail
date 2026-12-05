/* เลขรุ่นของโปรแกรมที่แสดงบนจอ อ่านจาก package.json ตัวเดียว ใช้ทั้งแถบชื่อหน้าต่างกับท้ายแถบเมนูซ้าย (BUGS ข้อ 203.68) */
import { version } from "../../package.json";

export const appVersion = version.replace("-", ".");
