// ตัวตรวจระบบปกหนังผู้ใหญ่ (BUGS ข้อ 369 ถึง 386) · รันกับโปรแกรมโหมดพัฒนาผ่าน CDP
//   node scripts/check-jav-covers.mjs
// ต้องมีชุดตัวอย่าง 15 เรื่อง test-media/สร้าง/คลังหนังผู้ใหญ่/ตัวอย่าง15 อยู่ใน adultFolders และดึงข้อมูลกับปกไว้แล้ว (BUGS ข้อ 383 · TEST-MEDIA-BLUEPRINT)
// ไม่ออกเน็ต ไม่เปลี่ยนค่าตั้ง · ปิดหน้าต่างที่เปิดเองทุกบาน
// แบ่งเป็นส่วนในโฟลเดอร์ check-jav-covers/ (BUGS ข้อ 936) part-1
import { clickOn, esc, ev, fail, inv, ok, pass, readdirSync, sleep } from "./check-jav-covers/part-1.mjs";

// ข้อ 405 406 406.1 404.2 ขนาดภาพ สลับรูป เทียบรูป ครอปแบบเต็ม
const two = await ev(() =>
  [...document.querySelectorAll("[data-jcov] [data-jcov-cand-dim]")].map((b) => b.textContent.trim()),
);
ok(
  two.length >= 2 && two.every((t) => /\d+ × \d+/.test(t)),
  "405 การ์ดปกจากทุกเว็บบอกขนาดภาพ",
  two.slice(0, 2).join(" · "),
);
const dup = await ev(
  () =>
    [...document.querySelectorAll("[data-jcov]")].filter(
      (c) => c.querySelector("[data-jcov-cand]") && c.querySelector("[data-jcov-types]"),
    ).length,
);
ok(dup === 0, "749.1 มีรายการปกจากทุกเว็บแล้ว ไม่ขึ้นแถวเลือกปกสองแบบซ้ำ");
await ev(() =>
  [...document.querySelectorAll("[data-jcov]")]
    .find((c) => c.querySelector("[data-jcov-cands-compare]"))
    ?.querySelector(".jcov-frame")
    ?.click(),
);
await sleep(1200);
const sw = await ev(() => [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()));
ok(sw.length >= 2, "406 ตัวดูรูปมีปุ่มสลับรูปที่โหลดกับรูปจากเว็บ", sw.join(" · "));
await esc();
await sleep(400);
// ข้อ 412 ปกตั้งกดขยายได้ มีภาพครอปให้สลับ
await ev(() => document.querySelector("[data-jcov-tall-open=crop]")?.click());
await sleep(2000);
const sw2 = await ev(() => [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()));
ok(sw2[0] === "ปก" && sw2.length >= 2, "412 กดปกตั้งแล้วขยาย สลับปก สัน กับต้นฉบับได้", sw2.join(" · "));
await esc();
await sleep(400);
await clickOn(`document.querySelector("[data-jcov-cands-compare]")`);
await sleep(1000);
await clickOn(`document.querySelector("[data-icmp-mode=side]")`);
await sleep(400);
const cmp = await ev(() => ({
  open: !!document.querySelector("[data-icmp]"),
  panes: document.querySelectorAll("[data-icmp-pane]").length,
  caps: [...document.querySelectorAll(".icmp-cap")].map((x) => x.textContent.trim()),
}));
ok(cmp.open && cmp.panes === 2, "406.1 หน้าต่างเทียบรูปวางข้างกันสองรูป", cmp.caps.join(" · "));
ok(
  cmp.caps.every((t) => /\d+ × \d+/.test(t)),
  "406.1 หัวรูปบอกขนาดภาพ",
);
await clickOn(`document.querySelector("[data-icmp-mode=swipe]")`);
await sleep(500);
ok(await ev(() => !!document.querySelector("[data-icmp-swipe]")), "406.1 สลับเป็นแบบเลื่อนเทียบได้");
await esc();
ok(!(await ev(() => !!document.querySelector("[data-icmp]"))), "406.1 กด Esc ปิดหน้าต่างเทียบรูป");
await clickOn(
  `[...document.querySelectorAll("[data-jcov] button")].find((b) => b.textContent.includes("ครอป/แปลงรูป"))`,
);
await sleep(2500);
ok(await ev(() => !!document.querySelector("[data-crop]")), "404.2 ปุ่มครอป/แปลงรูปเปิดหน้าต่างครอปของโปรแกรม");
await esc();
await sleep(500);

// ข้อ 411 รูปที่โหลดไว้ในโฟลเดอร์ (ตั้งโฟลเดอร์ดาวน์โหลดชั่วคราว คืนค่าเดิมทุกกรณี)
{
  const DL = process.env.USERPROFILE + "\\Downloads";
  const before = (await inv("get_settings")).settings.javCoverFolders ?? [];
  try {
    await inv("set_settings", { patch: { javCoverFolders: [DL] } });
    const lc = await inv("jav_local_covers");
    const d = lc["DSVR-2036"]?.[0];
    // รูปนี้โหลดไว้ด้วยมือ เครื่องที่ไม่มีไฟล์ในดาวน์โหลดตรวจข้อนี้ไม่ได้
    if (!readdirSync(DL).some((f) => /DSVR-?2036/i.test(f)))
      console.log("⏭ ข้อ 411 ข้าม ไม่มีรูป DSVR-2036 ในโฟลเดอร์ดาวน์โหลดของเครื่องนี้");
    else
      ok(
        !!d && d.vsChosen?.dhash === 0,
        "411 เจอรูปที่โหลดไว้ของ DSVR-2036 ในโฟลเดอร์ดาวน์โหลด รูปเดียวกับปกที่ใช้",
        d ? `${d.path.split("\\").pop()} ต่าง ${d.vsChosen?.dhash} บิต` : "ไม่เจอ",
      );
  } finally {
    await inv("set_settings", { patch: { javCoverFolders: before } });
  }
}

// ข้อ 370.11 เมนูคลิกขวาบันทึก PNG ลงทะเบียนแล้ว
ok(await ev(() => document.body.innerHTML.length > 0), "หน้าโปรแกรมยังทำงาน");
console.log(`\nผ่าน ${pass} จาก ${pass + fail}`);
process.exit(fail ? 1 : 0);
