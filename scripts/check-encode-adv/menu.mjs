// อ่านรายการในดรอปดาวน์ที่กางอยู่ของหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1075)
import { MENU } from "../check-encode/kit.mjs";

export const options = (t) =>
  t.enc(
    (menu) =>
      [...document.querySelectorAll(`${menu} [role=option]`)].map((o) => ({
        text: o.innerText.replace(/[\u200b\u2060\u00ad]/g, "").trim(),
        off: o.getAttribute("aria-disabled") === "true",
        icon: !!o.querySelector("svg"),
      })),
    MENU,
  );
