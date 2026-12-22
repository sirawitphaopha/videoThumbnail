// ข้อตรวจบันทึก ดึงใหม่ จอ 2K ลบหน้าเว็บ ของ check-jav-sites.mjs แยกจากไฟล์หลัก เนื้อเดิมไม่แก้ (BUGS ข้อ 1013)
import { btns, cell } from "./dialog.mjs";

export async function saving({ p, check, E, shot, keep }, at0) {
  await p.click("[data-site-save]");
  await p.waitForTimeout(400);
  check(
    "บันทึกเฉพาะช่องที่เลือก",
    JSON.stringify(await E(() => window.__log)) ===
      JSON.stringify([
        ["pick", "m0", { studio: "JavLibrary" }],
        ["save", "m0"],
      ]),
    await E(() => window.__log),
  );
  check("บันทึกแล้วช่องที่ใช้อยู่เปลี่ยนตามคลัง", (await p.getAttribute(cell("studio", "JavLibrary"), "aria-pressed")) === "true");
  // เลือกค่าไว้ก่อน ไม่งั้นปุ่มบันทึกกดไม่ได้อยู่แล้ว ดูไม่ออกว่าตอนดึงกันไว้จริงไหม
  await p.click(cell("director", "JavLibrary"));
  await E(() => (window.__fetchFail = true));
  await p.click("[data-site-refetch]");
  await p.waitForTimeout(100);
  check(
    "ระหว่างดึง ปุ่มไม่ขยับและกดบันทึกไม่ได้",
    (await btns(E)) === at0 && (await p.getAttribute("[data-site-save]", "aria-disabled")) === "true",
  );
  await p.waitForTimeout(600);
  check(
    "ดึงไม่สำเร็จบอกเหตุผล หน้าต่างยังใช้ต่อได้",
    await E(
      () =>
        document.querySelector(".toasts").innerText.includes("เว็บตอบ 503") &&
        document.querySelector("[data-site-refetch]").getAttribute("aria-disabled") === null,
    ),
  );
  await E(() => ((window.__fetchFail = false), (window.__log = [])));
  await p.click("[data-site-refetch]");
  await p.waitForTimeout(700);
  check(
    "ดึงใหม่สำเร็จ ถามเว็บใหม่จริง ค่าที่ได้ขึ้นในตาราง และยังไม่แตะคลัง",
    (await p.textContent(cell("runtime", "FANZA"))) === "121 นาที" &&
      JSON.stringify(await E(() => window.__log)) === JSON.stringify([["fetch", "TEST-001", true]]),
    await E(() => window.__log),
  );
  await p.setViewportSize({ width: 2560, height: 1392 });
  await p.waitForTimeout(400);
  const big = await E(() => {
    const d = document.querySelector(".dlg").getBoundingClientRect(),
      c = document.querySelector(".jcmp-card").getBoundingClientRect(),
      f = document.querySelector("[data-site-foot]").getBoundingClientRect();
    return {
      d: [d.width, d.height, Math.round(d.top - (innerHeight - d.bottom))],
      end: Math.round(innerHeight - c.bottom),
      foot: f.bottom <= innerHeight,
      cover: document.querySelector('[data-site-cover="JavLibrary"] img').getBoundingClientRect().height,
      row: document.querySelector('[data-site-cell="director|FANZA"]').getBoundingClientRect().height,
      // ที่ว่างใต้แถวสุดท้ายถึงขอบกล่องตาราง (BUGS ข้อ 1016)
      spare: (() => {
        const w = document.querySelector("[data-site-table]").parentElement;
        return Math.round(w.getBoundingClientRect().bottom - w.querySelector(".covrow").getBoundingClientRect().bottom);
      })(),
    };
  });
  await shot("3-จอ-2K");
  check(
    "จอ 2K หน้าต่างกว้าง 1800 อยู่กลาง ปกขยายเต็มที่ว่าง ตารางข้างหลังยาวถึงขอบล่าง",
    big.d[0] === 1800 &&
      big.d[1] === 920 &&
      big.cover > 180 &&
      big.spare <= 2 &&
      big.row < 30 &&
      Math.abs(big.d[2]) <= 1 &&
      big.end >= 0 &&
      big.end <= 2 &&
      big.foot,
    big,
  );
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(300);
  await p.keyboard.press("Escape");
  check("Esc ปิดหน้าต่าง", !(await p.$("[data-site-dialog]")));
  await p.fill(".jcmp-bar input", "TEST003");
  await p.waitForTimeout(400);
  await p.click('[data-site-row="TEST-003"]');
  await p.waitForTimeout(700);
  check(
    "ปกโหลดไม่ได้บอกเหตุผลตอนชี้ เว็บอื่นยังขึ้นรูป",
    await E(() => {
      const td = (s) => document.querySelector(`[data-site-cover="${s}"]`);
      return (
        td("JavLibrary").innerText.trim() === "โหลดรูปไม่ได้" &&
        td("JavLibrary").querySelector("[title]").title.includes("404") &&
        !!td("r18.dev").querySelector("img")
      );
    }),
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);

  // ลบหน้าเว็บที่เก็บไว้
  await p.fill(".jcmp-bar input", "");
  await E(() => (window.__log = []));
  await p.click("[data-site-clear]");
  await p.waitForTimeout(300);
  const asked = !!(await p.$("[data-site-clear-yes]"));
  if (asked) await p.click('.dlg >> text="ยกเลิก"');
  await p.waitForTimeout(200);
  check(
    "ลบหน้าเว็บ ถามก่อน กดยกเลิกแล้วไม่ลบ",
    asked && (await E(() => window.__log.length)) === 0 && !!(await p.$("[data-site-clear]")),
  );
  await p.click("[data-site-clear]");
  await p.click("[data-site-clear-yes]");
  await p.waitForTimeout(500);
  check(
    "ยืนยันแล้วลบ บอกจำนวนหน้า ตารางยังอยู่ครบ",
    (await E(
      () => window.__log.join() === "clear" && document.querySelector(".toasts").innerText.includes("300 หน้า"),
    )) &&
      !(await p.$("[data-site-clear]")) &&
      (await keep("all")) === 80,
  );
}
