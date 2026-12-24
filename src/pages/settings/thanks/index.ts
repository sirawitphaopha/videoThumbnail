/* พี่กันสั่ง 9 พ.ย. 2569 "อยากให้เมนูนึงในตั้งค่า นั่นคือเขียนว่าบางหน้าเราเอาไอเดีย เอาซอสโค้ดมาจากเจ้าไหน เขียนขอบคุณเขาหน่อย"
   ข้อความเช็กกับของจริง · ที่อยู่เว็บกดเปิดในเบราว์เซอร์หลัก รายการตายตัวอยู่ฝั่ง Rust โปรแกรมไม่ออกเน็ตเอง */
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import { BUILD } from "./build";
import { IDEAS } from "./ideas";
import { QUALITY } from "./quality";
import { THEMES } from "./themes";
import { TOOLS } from "./tools";
import type { ThanksGroup } from "./types";

export const THANKS: ThanksGroup[] = [...IDEAS, ...THEMES, ...TOOLS, ...BUILD, ...QUALITY];

/** ความหมายของชื่อสัญญาอนุญาตบนป้ายการ์ด (BUGS ข้อ 236.4) · แถวละ ชื่อ กับ ความหมายและที่ใช้ในโปรแกรมนี้ */
export const LICENSE_TIP: Tip = tip("data.LICENSE_TIP");
