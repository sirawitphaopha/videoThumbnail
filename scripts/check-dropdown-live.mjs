// ตัวตรวจดรอปดาวน์ตัวกลาง (components/Dropdown.tsx) ทุกหน้าในโปรแกรมจริง (BUGS ข้อ 923 923.1 923.2)
// ชี้เป็นแคปซูลไล่โทนจาง ตัวที่เลือกเป็นแคปซูลไล่โทนเข้มตัวหนังสือขาว ตัวเลือกไม่ล้น ไม่ตกบรรทัด กล่องไม่ออกนอกจอ
// เปิดดูอย่างเดียว ไม่เลือกค่า · กดเฉพาะปุ่มที่บอกว่าเปิดรายการ (aria-haspopup listbox) รายชื่อไฟล์ล่าสุดหน้าตาเหมือนกันแต่กดแล้วเปิดหนัง ห้ามกด
// node scripts/check-dropdown-live.mjs [ชื่อหน้า ...] [--shots โฟลเดอร์] [--prove ใส่สไตล์เดิมชั่วคราว ต้องแดง]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--shots");
const shots = at >= 0 ? args.splice(at, 2)[1] : "";
const prove = args.includes("--prove");
const only = args.filter((a) => !a.startsWith("--"));
const c = await connect();
const ev = c.evaluate;
const results = [];
// ปุ่มย่อเมนูหน้าตาเหมือนเมนู กดแล้วค่าที่ผู้ใช้ตั้งเปลี่ยน ห้ามกด
const NAV = `[...document.querySelectorAll(".nav:not(.navtoggle)")].filter((e) => e.getClientRects().length)`;
const SECS = `[...document.querySelectorAll("[data-setnav]")].filter((e) => e.getClientRects().length)`;
const BTNS = `[...document.querySelectorAll('button.dd[aria-haspopup="listbox"]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.classList.contains("off"))`;

/** วัดรายการที่กางอยู่ คืนข้อที่ผิด */
const measure = () => {
  const opts = [...document.querySelectorAll('.menu[role="listbox"] .opt')].filter((e) => e.getClientRects().length);
  if (!opts.length) return null;
  const box = opts[0].closest(".menu").getBoundingClientRect();
  const bad = new Set();
  const name = (e) => e.innerText.replace(/\s+/g, " ").slice(0, 24);
  const pill = (e, what) => {
    const s = getComputedStyle(e);
    if (!s.backgroundImage.includes("gradient")) bad.add(`${what}ไม่ไล่โทน ${name(e)}`);
    if (parseFloat(s.borderTopLeftRadius) < e.offsetHeight / 2) bad.add(`${what}ไม่มน ${name(e)}`);
  };
  const free = opts.find((e) => !e.matches(".on, .off"));
  const had = free?.classList.contains("hi");
  if (free) {
    free.classList.add("hi");
    pill(free, "ตัวที่ชี้");
    if (!had) free.classList.remove("hi");
  }
  for (const e of opts) {
    if (e.scrollWidth > e.clientWidth + 1) bad.add(`ล้น ${name(e)}`);
    if (e.offsetHeight > 44) bad.add(`ตกบรรทัด ${name(e)}`);
    if (!e.classList.contains("on")) continue;
    pill(e, "ตัวที่เลือก");
    for (const x of [e, ...e.querySelectorAll("span:not(.mm-tag)")]) {
      const rgb = getComputedStyle(x)
        .color.match(/[\d.]+/g)
        .map(Number);
      if (x.textContent.trim() && Math.min(...rgb.slice(0, 3)) < 200) bad.add(`ตัวหนังสือเข้มบนพื้นเข้ม ${name(x)}`);
    }
  }
  if (box.left < 0 || box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)
    bad.add("กล่องออกนอกจอ");
  const clip = {
    x: Math.max(0, box.left - 3),
    y: Math.max(0, box.top - 3),
    width: box.width + 6,
    height: box.height + 6,
  };
  return { n: opts.length, bad: [...bad], clip };
};

async function scan(where) {
  const count = await ev(`${BTNS}.length`);
  for (let i = 0; i < count; i++) {
    const btn = `${BTNS}[${i}]`;
    const label = await ev(`${btn}?.getAttribute("aria-label")?.slice(0, 50) ?? ""`);
    if (!label) continue;
    await ev(`(() => { const e = ${btn}; e.scrollIntoView({ block: "center", behavior: "instant" }); })()`);
    // เลื่อนจอปิดรายการที่กางอยู่ รอให้นิ่งก่อนกด
    await sleep(220);
    await ev(`${btn}.click()`);
    let r = null;
    for (let t = 0; t < 12 && !r; t++) {
      await sleep(120);
      r = await ev(`(${measure})()`);
    }
    await sleep(160);
    if (r && shots) {
      const im = await c.send("Page.captureScreenshot", { format: "png", clip: { ...r.clip, scale: 1 } });
      writeFileSync(join(shots, `${String(results.length + 1).padStart(2, "0")}.png`), Buffer.from(im.data, "base64"));
    }
    const bad = r ? r.bad : ["กดแล้วไม่กาง"];
    results.push(!bad.length);
    console.log(
      `${bad.length ? "❌" : "✅"} ${String(results.length).padStart(2, "0")} ${where} | ${label} | ${r?.n ?? 0} ข้อ ${bad.slice(0, 4).join(" ; ")}`,
    );
    await ev(`(() => { const e = ${btn}; if (e?.getAttribute("aria-expanded") === "true") e.click(); })()`);
    await sleep(120);
  }
}

const dialog = `[...document.querySelectorAll("[role=dialog]")].some((e) => e.getClientRects().length)`;
if (await ev(dialog)) {
  console.log("มีหน้าต่างเปิดอยู่ในโปรแกรม ปิดก่อนแล้วรันใหม่");
  c.close();
  process.exit(2);
}
const start = await ev(`${NAV}.findIndex((e) => e.classList.contains("on"))`);
try {
  if (prove)
    await ev(
      `document.head.insertAdjacentHTML("beforeend", '<style id="ddprove">.opt{border-radius:7px!important;background-image:none!important}</style>')`,
    );
  const navs = await ev(`${NAV}.map((e) => e.innerText.split("\\n")[0])`);
  for (const [i, name] of navs.entries()) {
    if (only.length && !only.some((o) => name.includes(o))) continue;
    await ev(`${NAV}[${i}].click()`);
    await sleep(900);
    const secs = await ev(`${SECS}.map((e) => e.innerText.split("\\n")[0])`);
    if (!secs.length) await scan(name);
    for (const [j, sec] of secs.entries()) {
      await ev(`${SECS}[${j}].click()`);
      await sleep(450);
      await scan(`${name} ${sec}`);
    }
  }
} finally {
  await ev(`document.getElementById("ddprove")?.remove(); ${NAV}[${start}]?.click()`);
  c.close();
}
const ok = results.filter(Boolean).length;
console.log(`ผ่าน ${ok} จาก ${results.length} ช่อง`);
process.exit(results.length && ok === results.length ? 0 : 1);
