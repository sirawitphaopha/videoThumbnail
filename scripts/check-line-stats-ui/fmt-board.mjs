// หน้าต่างไฟล์ที่จัดบรรทัดแล้ว สามแท็บ (BUGS ข้อ 697 726.1 1060.1) · แยกจาก check-line-stats-ui.mjs เนื้อโค้ดยกมาทั้งก้อน
export async function fmtBoard(ctx) {
  const { ROOT, check, join, n, p, readFileSync } = ctx;
  // หน้าต่างไฟล์ที่จัดบรรทัดแล้ว แท็บ Rust กับ TypeScript กับ CSS ปุ่ม ⓘ อธิบายทั้งสองฝั่ง (BUGS ข้อ 726.1 726.3)
  const fs = JSON.parse(readFileSync(join(ROOT, "src/pages/settings/lines/fmtStatus.json"), "utf8")),
    doneOf = (k) => fs[k].filter((r) => r.at).length;
  await p.click("[data-fmt-open]");
  await p.waitForSelector("[data-fmt-board]");
  await p.waitForTimeout(400);
  const board = () =>
    p.evaluate(() => {
      const b = document.querySelector("[data-fmt-board]"),
        d = b.closest(".dlg").getBoundingClientRect(),
        bars = b.querySelector(".fmb-bars"),
        list = b.querySelector(".fmb-list").getBoundingClientRect();
      return {
        ฝั่ง: b.dataset.fmtBoard,
        จัดแล้ว: b.querySelector("[data-fmt-done] b").textContent,
        ทั้งหมด: b.querySelector("[data-fmt-done] em").textContent,
        แถว: b.querySelectorAll("[data-fmt-file]").length,
        โฟลเดอร์: b.querySelectorAll("[data-fmt-dir]").length,
        ในจอ: d.bottom <= innerHeight && d.top >= 0,
        รายชื่อสูง: Math.round(list.height),
        แถบสูง: Math.round(bars.getBoundingClientRect().height),
        ตัดคำ: [...b.querySelectorAll(".fmb-name")]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent),
      };
    });
  const tipText = async () => {
    await p.click(".fmb-tabs .infob");
    await p.waitForTimeout(350);
    const t = await p.evaluate(() => document.body.innerText);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(250);
    return t;
  };
  const okBoard = (b, k) =>
    b.ฝั่ง === k &&
    n(b.จัดแล้ว) === doneOf(k) &&
    n(b.ทั้งหมด) === fs[k].length &&
    b.แถว === doneOf(k) &&
    b.ในจอ &&
    b.แถบสูง <= 268 &&
    b.รายชื่อสูง >= 120 &&
    !b.ตัดคำ.length;
  const r1 = await board(),
    t1 = await tipText();
  check(
    "แท็บ Rust ยอดตรงไฟล์ข้อมูล ปุ่ม ⓘ บอกว่าใช้ rustfmt",
    okBoard(r1, "rust") && t1.includes("ใช้ rustfmt ซึ่งเป็น"),
    JSON.stringify(r1),
  );
  await p.click('.fmb-tabs button:has-text("TypeScript")');
  await p.waitForTimeout(300);
  const r2 = await board(),
    t2 = await tipText();
  check(
    "แท็บ TypeScript กับ CSS ยอดตรงไฟล์ข้อมูล ปุ่ม ⓘ บอกว่าใช้ Prettier และแยกสองภาษา",
    okBoard(r2, "ui") && t2.includes("ใช้ Prettier ซึ่ง") && t2.includes("คุมหน้าตา เช่น สี"),
    JSON.stringify(r2),
  );
  // แท็บสคริปต์ ตัวตรวจที่แบ่งเป็นส่วนนับรวมกลุ่มเดียว (BUGS ข้อ 1060.1)
  await p.click('.fmb-tabs button:has-text("สคริปต์")');
  await p.waitForTimeout(300);
  const r3 = await board(),
    t3 = await tipText();
  check(
    "แท็บสคริปต์ ยอดตรงไฟล์ข้อมูล หกกลุ่ม ปุ่ม ⓘ บอกว่าใช้ Prettier",
    okBoard(r3, "scripts") && r3.โฟลเดอร์ === 6 && t3.includes("ใช้ Prettier ตัวเดียวกับฝั่งหน้าจอ"),
    JSON.stringify(r3),
  );
  await p.click('.fmb-tabs button:has-text("TypeScript")');
  await p.waitForTimeout(300);
  await p.click('[data-fmt-dir="pages/settings"]');
  await p.waitForTimeout(250);
  const only = await p.evaluate(() => [...document.querySelectorAll("[data-fmt-file]")].map((e) => e.dataset.fmtFile));
  check(
    "กดโฟลเดอร์ของหน้าตั้งค่า เหลือเฉพาะไฟล์ในหน้านั้น",
    only.length > 0 && only.every((f) => f.startsWith("pages/settings/")),
    only.length,
  );
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(400);
  const small = await board();
  check("จอ 1280 หน้าต่างอยู่ในจอ รายชื่อยังเห็น", small.ในจอ && small.รายชื่อสูง >= 100, JSON.stringify(small));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  check("กด Esc ปิดหน้าต่าง", await p.evaluate(() => !document.querySelector("[data-fmt-board]")), "");
}
