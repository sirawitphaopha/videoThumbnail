// การ์ดฟอนต์กับ crate ในหน้าขอบคุณ และสวิตช์เฝ้าโฟลเดอร์ · แยกจาก check-name-page.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
import { famOf } from "./part-2.mjs";

export async function thanksAndFolders(p, check, w, h) {
  // ฟอนต์ชื่อสามตัวอยู่ในหน้าขอบคุณ ไอคอนตัว M ใช้ฟอนต์นั้นจริง (BUGS ข้อ 302)
  await p.evaluate(() => document.querySelector("[data-setnav=thanks]")?.click());
  const th = await p.evaluate(() =>
    ["Fraunces", "Gloock", "DM Serif Display", "Roboto"].map((n) => {
      const r = [...document.querySelectorAll("[data-thanks-row]")].find(
        (e) => e.querySelector(".thankname b")?.textContent === "ฟอนต์ " + n,
      );
      if (!r) return false;
      const wEl = r.querySelector(".thankwhat");
      const rg = document.createRange();
      rg.selectNodeContents(wEl);
      const lh = parseFloat(getComputedStyle(wEl).lineHeight) || 18;
      const tops = [...rg.getClientRects()]
        .filter((x) => x.width > 0)
        .map((x) => x.top + x.height / 2)
        .sort((x, y) => x - y);
      let lines = 0,
        last = -1e9;
      for (const y of tops) {
        if (y - last > lh / 2) {
          lines++;
          last = y;
        }
      }
      window.__thLines = (window.__thLines || []).concat(n + "=" + lines);
      return getComputedStyle(r.querySelector(".thankicon b")).fontFamily.includes(n) && lines <= 2;
    }),
  );
  check(
    `${w}x${h} หน้าขอบคุณมีฟอนต์ Fraunces Gloock DM Serif Display Roboto ไอคอนใช้ฟอนต์นั้น คำอธิบายไม่เกินสองบรรทัด`,
    th.every(Boolean),
    th.join(",") +
      " " +
      (await p.evaluate(() => {
        const x = window.__thLines;
        window.__thLines = [];
        return (x || []).join(" ");
      })),
  );
  // สวิตช์เฝ้าโฟลเดอร์หนัง ใต้แถวอ่านโฟลเดอร์ใหม่ ตั้งต้นเปิด คำอธิบายไม่เกินสองบรรทัด สวิตช์อยู่ในแถว กดแล้วปิด (BUGS ข้อ 312.1)
  await p.evaluate(() => document.querySelector("[data-setnav=folders]")?.click());
  const wr = async () =>
    p.evaluate(() => {
      const r = document.querySelector("[data-files-row=watch]");
      if (!r) return null;
      const prev = r.previousElementSibling?.querySelector(".lbl")?.firstChild?.textContent?.trim() ?? "";
      const sm = r.querySelector(".small");
      const lh = parseFloat(getComputedStyle(sm).lineHeight) || 18;
      const sw = r.querySelector("[role=switch]");
      const a = r.getBoundingClientRect(),
        b = sw.getBoundingClientRect();
      return {
        prev,
        label: r.querySelector(".lbl").firstChild.textContent.trim(),
        desc: sm.textContent.replace(/[\u200b\u2060]/g, ""),
        lines: Math.round(sm.getBoundingClientRect().height / lh),
        on: sw.getAttribute("aria-checked"),
        inside: b.right <= a.right + 0.5 && b.left >= a.left && b.top >= a.top && b.bottom <= a.bottom + 0.5,
      };
    });
  const w0 = await wr();
  check(
    `${w}x${h} แถวเฝ้าโฟลเดอร์หนังอยู่ใต้แถวอ่านโฟลเดอร์ใหม่ สวิตช์ตั้งต้นเปิด คำอธิบายบอก crate notify (ห้องสมุด Rust) ไม่เกินสองบรรทัด`,
    w0 &&
      w0.prev === "อ่านโฟลเดอร์ใหม่ทุกครั้งที่เปิดโปรแกรม" &&
      w0.label === "เฝ้าโฟลเดอร์หนัง" &&
      w0.on === "true" &&
      w0.inside &&
      w0.lines <= 2 &&
      w0.desc.includes("crate notify (ห้องสมุด Rust)") &&
      w0.desc.includes("รอให้เสร็จก่อน"),
    JSON.stringify(w0),
  );
  if (w === 1280)
    await (await p.$("[data-files-row=watch]"))?.screenshot({ path: "docs/report-2026-12-08/15-ตั้งค่า-เฝ้าโฟลเดอร์.png" });
  await p.click("[data-files-row=watch] [role=switch]");
  await p.waitForTimeout(250);
  check(`${w}x${h} กดสวิตช์เฝ้าโฟลเดอร์แล้วปิด`, (await wr())?.on === "false");
  await p.click("[data-files-row=watch] [role=switch]");
  await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelector("[data-setnav=thanks]")?.click());
  // หน้าตั้งค่าเรียกห้องสมุด Rust ว่า crate (ห้องสมุด Rust) ชื่ออังกฤษก่อนแล้ววงเล็บไทย (BUGS ข้อ 311.1)
  const cr = await p.evaluate(() => {
    const rows = [...document.querySelectorAll("[data-thanks-row]")];
    const r = rows.find((e) => e.querySelector(".thankname b")?.textContent === "crate อื่น ๆ");
    const onnx = rows.find((e) => e.querySelector(".thankname b")?.textContent === "ONNX Runtime");
    if (!r) return null;
    const b = r.querySelector(".thankname b");
    const lh = parseFloat(getComputedStyle(b).lineHeight) || 20;
    return {
      lines: Math.round(b.getBoundingClientRect().height / lh),
      sub: r.querySelector("[data-thanksub]")?.textContent ?? "",
      onnx: onnx?.querySelector(".thankwhat")?.textContent ?? "",
      old:
        document.body.innerText.includes("ห้องสมุด Rust อื่น") &&
        !document.body.innerText.includes("crate (ห้องสมุด Rust) อื่น"),
    };
  });
  check(
    `${w}x${h} การ์ด crate อื่น ๆ ชื่อบรรทัดเดียว ใต้ชื่อเขียน (ห้องสมุด Rust) การ์ด ONNX เขียน crate ort (ห้องสมุด Rust)`,
    cr && cr.lines === 1 && cr.sub === "(ห้องสมุด Rust)" && cr.onnx.includes("crate ort (ห้องสมุด Rust)") && !cr.old,
    JSON.stringify(cr),
  );
  if (w === 1280)
    await (
      await p.$("[data-thanks-row]:has([data-thanks-file])")
    )?.screenshot({ path: "docs/report-2026-12-08/14-ขอบคุณ-crate.png" });
  await p.evaluate(() => document.querySelector("[data-setnav=fonts]")?.click());
  check(`${w}x${h} กลับเป็น Fraunces ได้`, (await famOf(p)).nav.includes("Fraunces"));
}
