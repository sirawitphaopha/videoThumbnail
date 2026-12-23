// หน้าต่างถามตอนกดปิดโปรแกรม สามบาน งานที่กำลังทำ คู่รูปปกที่ยังไม่ยืนยัน ซับที่ยังไม่บันทึก (BUGS ข้อ 1069 · src/components/closeguard)
// ระบบจำลอง ต้องมี vite พอร์ต 1420 · ส่งเหตุการณ์แบบเดียวกับ app/jobs.rs guard_close ไม่ปิดโปรแกรมจริง (window.__closeDry)
// node scripts/check-close-ask.mjs [--red] · --red ทำโค้ดพังชั่วคราวแล้วต้องแดง คืนไฟล์ให้เอง
import { mkdirSync } from "node:fs";
import { openEncode } from "./check-encode/sim.mjs";
import { redRun } from "./lib/red-run.mjs";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = await import("playwright");

if (process.argv.includes("--red")) {
  const dir = "src/components/closeguard";
  redRun(
    ["node", "scripts/check-close-ask.mjs"],
    [
      {
        name: "ไม่บอกว่าคิว encode จำไว้ให้",
        file: `${dir}/JobsAsk.tsx`,
        from: "encodeLeft > 0 &&",
        to: "encodeLeft > 99 &&",
        want: "บอกว่าจำไว้ให้กี่เรื่อง",
      },
      {
        name: "กดหยุดงานแล้วปิดได้ซ้ำ",
        file: `${dir}/JobsAsk.tsx`,
        from: "setClosing(true);",
        to: "",
        want: "กดซ้ำไม่ได้",
      },
      {
        name: "ถามสองบานพร้อมกัน",
        file: "src/components/CloseGuard.tsx",
        from: "pairs && !jobs} asked",
        to: "pairs} asked",
        want: "ถามทีละบาน",
      },
      {
        name: "กดปิดโดยไม่ยืนยันแล้วไม่ปิด",
        file: `${dir}/PairsAsk.tsx`,
        from: "onDone();\n                closeNow();",
        to: "onDone();",
        want: "ปิดโดยไม่ยืนยัน ปิดโปรแกรม",
      },
    ],
  );
  process.exit(process.exitCode ?? 0);
}

const OUT = "test-media/ผลเทส/encode-คืนนี้/ภาพ-ถามก่อนปิด";
mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};

const browser = await chromium.launch();
/** เปิดหน้าใหม่ที่มีคิวตามที่ให้ คืนตัวช่วย */
async function open(seed, tone = null) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => check("หน้าไม่ล้ม", false, e.message));
  await page.addInitScript(() => {
    window.__closeDry = true;
  });
  await openEncode(page, { seed, hold: 40, tone });
  const send = (event, payload) => page.evaluate(([e, p]) => window.__emit(e, p), [event, payload]);
  const dialogs = () => page.locator(".dlg:visible").allInnerTexts();
  const closed = () => page.evaluate(() => !!window.__closedDry);
  /** ขอบซ้ายขวาของข้อความกับปุ่มต้องไม่ล้นหน้าต่าง */
  const fits = () =>
    page.evaluate(() => {
      const d = document.querySelector(".dlg").getBoundingClientRect();
      return [...document.querySelectorAll(".dlg button, .dlg .closeask > div, .dlg .closeask-note > div")]
        .map((e) => e.getBoundingClientRect())
        .every((b) => b.left >= d.left && b.right <= d.right + 0.5 && b.bottom <= innerHeight);
    });
  return { page, send, dialogs, closed, fits };
}

async function jobs() {
  const { page, send, dialogs, fits } = await open([
    { file: "main", state: "work" },
    { file: "hdr10" },
    { file: "long" },
  ]);
  await page.evaluate(() => (window.__enc.queue.running = true));
  await send("close-blocked", 1);
  const line = page.locator("[data-close-encode]");
  await line.waitFor({ timeout: 5000 }).catch(() => {});
  check("คิว encode เดินอยู่ บอกว่าจำไว้ให้กี่เรื่อง", /3 เรื่องจำไว้ให้/.test((await dialogs())[0] ?? ""), await dialogs());
  check("ข้อความกับปุ่มอยู่ในหน้าต่าง", await fits());
  await page.screenshot({ path: `${OUT}/งานกำลังทำ.png` });
  await send("close-pairs", 2);
  await page.waitForTimeout(150);
  check("มีงานทำอยู่ ถามทีละบาน", (await dialogs()).length === 1, (await dialogs()).length);
  await page.getByRole("button", { name: "หยุดงานแล้วปิดโปรแกรม" }).click();
  check("กดแล้วปุ่มบอกว่ากำลังหยุด กดซ้ำไม่ได้", await page.locator("[data-closing]").isVisible());
  await page.close();
}

async function idleQueue() {
  const { page, send, dialogs } = await open([{ file: "main" }]);
  await send("close-blocked", 2);
  await page.locator(".dlg:visible").waitFor();
  await page.waitForTimeout(200);
  const said = (await dialogs())[0] ?? "";
  check("งานอื่นทำอยู่แต่คิว encode ไม่ได้เดิน ไม่พูดถึงคิว", said.includes("2 งาน") && !said.includes("encode"), said);
  await page.getByRole("button", { name: "ทำงานต่อ" }).click();
  check("กดทำงานต่อ หน้าต่างปิด", !(await dialogs()).length);
  await page.close();
}

async function pairs() {
  const { page, send, dialogs, closed, fits } = await open([], "night");
  await send("close-pairs", 2);
  await page.locator("[data-closepairs]").waitFor();
  check("คู่รูปปก บอกจำนวนที่รอ", /ยังไม่ได้ยืนยัน \d+ คู่/.test((await dialogs())[0]), await dialogs());
  check("คู่รูปปก อยู่ในหน้าต่าง", await fits());
  await page.screenshot({ path: `${OUT}/คู่รูปปก-มืด.png` });
  await page.click("[data-closepairs-back]");
  check("กลับไปดูก่อน ไปหน้าจับคู่ปกและไม่ปิด", !(await closed()) && (await page.locator('[data-nav="link"].on').count()) === 1);
  await send("close-pairs", 2);
  await page.click("[data-closepairs-skip]");
  check("ปิดโดยไม่ยืนยัน ปิดโปรแกรม", await closed());
  await page.close();
}

async function sub() {
  const { page, send, dialogs, closed, fits } = await open([]);
  await send("close-subdirty", "ซับตัวอย่าง.th.ass");
  await page.locator("[data-closesub]").waitFor();
  check("ซับยังไม่บันทึก บอกชื่อไฟล์", (await dialogs())[0].includes("ซับตัวอย่าง.th.ass"), await dialogs());
  check("ซับยังไม่บันทึก อยู่ในหน้าต่าง", await fits());
  await page.screenshot({ path: `${OUT}/ซับยังไม่บันทึก.png` });
  await page.keyboard.press("Escape");
  check("กด Esc ปิดหน้าต่าง ไม่ปิดโปรแกรม", !(await dialogs()).length && !(await closed()));
  await page.close();
}

const done = await Promise.allSettled([jobs(), idleQueue(), pairs(), sub()]);
for (const d of done) if (d.status === "rejected") check("ทำจนจบ", false, d.reason.message.split("\n")[0]);
await browser.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ภาพ ${OUT}`);
process.exit(fail ? 1 : 0);
