// ตัวตรวจถาวรของหน้าคลังภาพ (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html) ในระบบจำลองหน้าโปรแกรม (theme-live-app.html)
// เมนูซ้าย → คลังว่าง → ใส่หัวใจกับภาพที่บันทึก → แบบรายชื่อเรื่อง (ค่าตั้งต้น) → ตัวกรอง → ช่องค้น → แบบแยกตามเรื่อง → แบบตามวันที่เก็บ
// → ภาพย่อถอดเฉพาะที่เห็น → กดภาพดูเต็มจอ → คลิกขวา บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนัง แตกเฟรม → ไฟล์หนังหาย → โครงจาง
// เบราว์เซอร์ไม่มีหน้าต่าง ไม่ขึ้นจอ · ใช้: npx vite --port 1420 แล้ว node scripts/check-gallery.mjs · SHOTS=1 ถ่ายภาพลงโฟลเดอร์ในอาร์กิวเมนต์แรก
// แบ่งเป็นส่วนในโฟลเดอร์ check-gallery/ (BUGS ข้อ 936) part-1 · part-2 · part-3
import { A, b, check, errs, fail, p, pass, sleep, until } from "./check-gallery/part-1.mjs";
import { menuOf, pickMenu } from "./check-gallery/part-2.mjs";
import "./check-gallery/part-3.mjs";

let mi; // ส่วนนี้กำหนดค่าใหม่ก่อนใช้ทุกครั้ง ใช้ตัวแปรของตัวเอง (แบ่งไฟล์ BUGS ข้อ 936)
// แผงกางแล้วปุ่มถัดไปหลบมาทางซ้าย หุบแล้วกลับที่เดิม (BUGS ข้อ 807.1 818)
const nextSpot = () =>
  p.evaluate(() => {
    const b = document.querySelector('button[title^="ถัดไป (→"]'),
      q = b?.getBoundingClientRect(),
      r = document.querySelector("[data-facts-open]");
    return { ปุ่มขวาสุด: q ? Math.round(q.right) : null, จอ: innerWidth, กาง: !!r };
  });
const npOpen = await nextSpot();
await p.evaluate(() => document.querySelector('.ivw-btn[title="ข้อมูลรูป"]')?.click());
await sleep(500);
const npShut = await nextSpot();
check(
  "807.1 แผงข้อมูลกาง ปุ่มถัดไปไม่โดนแผงทับ หุบแล้วกลับชิดขวา",
  npOpen.ปุ่มขวาสุด === null ||
    (npOpen.กาง && npOpen.ปุ่มขวาสุด <= npOpen.จอ - 312 && !npShut.กาง && npShut.ปุ่มขวาสุด > npShut.จอ - 100),
  JSON.stringify([npOpen, npShut]),
);
await p.keyboard.press("Escape");
await sleep(200);
await p.keyboard.press("Escape");
await sleep(300);
// คลิกขวา ดูรายละเอียดภาพ คล้าย MediaInfo (203.47)
mi = await menuOf(120);
check(
  "203.47 เมนูมีข้อดูรายละเอียดภาพ",
  mi.some((x) => x.t === "ดูรายละเอียดภาพ" && !x.dis),
  mi.map((x) => x.t).join(" | "),
);
await pickMenu("ดูรายละเอียดภาพ");
await until(() => p.$("[data-galinfo] .mih"), 4000);
await sleep(800);
const gi = await p.evaluate(() => {
  const d = document.querySelector("[data-galinfo]");
  return d
    ? {
        heads: [...d.querySelectorAll(".mih")].map((x) => x.textContent.trim()),
        keys: [...d.querySelectorAll(".mir > span:first-child")].map((x) => x.textContent.trim()),
      }
    : null;
});
check(
  "203.47 หน้าต่างรายละเอียดมีส่วนภาพในคลัง (เรื่อง เฟรม บันทึกเป็นไฟล์ ที่อยู่ไฟล์) และ MediaInfo ของไฟล์",
  !!gi &&
    gi.heads[0] === "ภาพในคลัง" &&
    ["เรื่อง", "เฟรม", "บันทึกเป็นไฟล์", "ที่อยู่ไฟล์"].every((k) => gi.keys.includes(k)) &&
    gi.heads.length >= 2,
  JSON.stringify(gi && { heads: gi.heads, keys: gi.keys.slice(0, 8) }),
);
// หน้าต่างรายละเอียด หัวตรึง เส้นใต้หัวไม่เลื่อนหาย ปุ่มปิด กดข้างนอกปิด Esc ปิด (203.48 203.48.1 · web-craft 6.24)
const st = await p.evaluate(async () => {
  const h = document.querySelector(".dlg:has(.galinfo-scroll) > h4"),
    sc = document.querySelector("[data-galinfo-scroll]");
  if (!h || !sc) return null;
  const t0 = h.getBoundingClientRect().top,
    b0 = sc.getBoundingClientRect().top;
  sc.scrollTop = 300;
  await new Promise((z) => setTimeout(z, 200));
  return {
    moved: sc.scrollTop,
    headDy: Math.round(h.getBoundingClientRect().top - t0),
    boxDy: Math.round(sc.getBoundingClientRect().top - b0),
    line: getComputedStyle(sc).borderTopWidth,
    close: !!document.querySelector("[data-galinfo-close]"),
  };
});
check(
  "203.48 เลื่อนเนื้อหาแล้วหัวรายละเอียดภาพไม่ขยับ มีปุ่มปิด",
  !!st && st.moved > 0 && st.headDy === 0 && st.close,
  JSON.stringify(st),
);
check("203.48.1 เส้นใต้หัวอยู่ที่กรอบของกล่องที่เลื่อน ไม่เลื่อนหาย", !!st && st.line === "1px" && st.boxDy === 0, JSON.stringify(st));
await p.click("[data-galinfo-close]");
await sleep(300);
check("203.48 กดปุ่มปิดแล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
await menuOf(120);
await pickMenu("ดูรายละเอียดภาพ");
await until(() => p.$("[data-galinfo]"), 3000);
await p.mouse.click(30, 400);
await sleep(300);
check("203.48 กดพื้นข้างนอกแล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
await menuOf(120);
await pickMenu("ดูรายละเอียดภาพ");
await until(() => p.$("[data-galinfo]"), 3000);
await p.keyboard.press("Escape");
await sleep(300);
check("203.48 กด Esc แล้วหน้าต่างรายละเอียดหาย", !(await p.$("[data-galinfo]")));
mi = await menuOf(1500, A).catch(() => []);
await p.keyboard.press("Escape");
await sleep(200);

check("ไม่มีข้อผิดพลาดในหน้า", !errs.length, errs.slice(0, 3).join(" | "));
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
