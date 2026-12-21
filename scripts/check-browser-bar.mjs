// แถบบนของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · 433.3 · src/browser/BrowserBar.tsx · src-tauri/src/app/javmeta/browser.rs · เขียน 12 ธ.ค. 2569)
// เปิด browser.html ด้วย Playwright แทนฝั่ง Rust ด้วยตัวจำลองในหน้า (แท็บ ลิงก์ ย้อนกลับ ไปข้างหน้า แท็บใหม่ ปิดแท็บ) ไม่ต้องเปิดโปรแกรม ใช้ได้บนเครื่องคลาวด์
// ที่ตัวตรวจนี้ไม่ครอบ หน้าเว็บจริงในแท็บ (WebView2 ของ Windows) การวางหน้าเว็บใต้แถบตอนย่อขยายหน้าต่าง ลิงก์ target=_blank เปิดเป็นแท็บ พี่กันต้องลองบนคอม
// node scripts/check-browser-bar.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
// แบ่งเป็นส่วนในโฟลเดอร์ check-browser-bar/ (BUGS ข้อ 936) part-1
import { b, check, errs, lastCall, p, results, vite } from "./check-browser-bar/part-1.mjs";

const many = await p.evaluate(() => {
  const row = document.querySelector(".bbar-tabs").getBoundingClientRect(),
    plus = document.querySelector("[data-browser-new]").getBoundingClientRect();
  const tops = new Set(
    [...document.querySelectorAll(".bbar-tab")].map((t) => Math.round(t.getBoundingClientRect().top)),
  );
  const narrow = [...document.querySelectorAll(".bbar-tab:not(.on)")].map(
    (t) => getComputedStyle(t.querySelector(".bbar-tx")).display,
  );
  const onX = getComputedStyle(document.querySelector(".bbar-tab.on .bbar-tx")).display;
  return {
    plusIn: plus.right <= row.right + 0.5 && plus.width >= 27,
    oneRow: tops.size === 1,
    h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height),
    narrowHidden: narrow.every((d) => d === "none"),
    onX,
  };
});
check("แท็บ 16 แท็บยังอยู่แถวเดียว ปุ่มแท็บใหม่ยังเห็นครบ แถบสูง 120", many.plusIn && many.oneRow && many.h === 120, many);
check("แท็บแคบ กากบาทของแท็บที่ไม่ได้เลือกซ่อน แท็บที่เลือกยังมีกากบาท", many.narrowHidden && many.onX !== "none", many);

// ลิงก์ถูกกัน ขึ้นป้าย อนุญาต เปิดในเบราว์เซอร์ ปิดป้าย (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7)
await p.evaluate(() => {
  const S = window.__S;
  S.tabs.splice(3);
  window.__push(structuredClone(S));
});
await p.waitForTimeout(150);
check("ไม่มีลิงก์ถูกกัน ไม่มีป้าย", (await p.$("[data-browser-blocked]")) === null, null);
await p.evaluate(() => {
  const S = window.__S;
  S.blocked = { url: "https://ads.example.net/landing?x=1", host: "ads.example.net", tab: S.active, popup: false };
  window.__push(structuredClone(S));
});
await p.waitForTimeout(150);
const blk = await p.evaluate(() => {
  const el = document.querySelector("[data-browser-blocked]");
  if (!el) return null;
  const r = el.getBoundingClientRect(),
    row = document.querySelector(".bbar-tabs").getBoundingClientRect();
  const kids = [...el.children].map((k) => k.getBoundingClientRect());
  return {
    text: el.querySelector(".bbar-block-t").textContent,
    title: el.title,
    err: !!document.querySelector("[data-browser-err]"),
    h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height),
    inRow: r.top >= row.top && r.bottom <= row.bottom,
    right: Math.round(window.innerWidth - r.right),
    kidsIn: kids.every((k) => k.left >= r.left - 0.5 && k.right <= r.right + 0.5),
    noDot: !el.textContent.includes("·"),
    clip: (() => {
      const t = el.querySelector(".bbar-block-t");
      return t.scrollWidth > t.clientWidth + 0.5 || getComputedStyle(t).maskImage !== "none";
    })(),
  };
});
check(
  "ลิงก์ถูกกัน ขึ้นป้ายบอกชื่อเว็บ ชี้แล้วเห็นลิงก์เต็ม ไม่มีจุดกลางคั่น",
  blk?.text === "กันลิงก์ไป ads.example.net" &&
    blk.title === "https://ads.example.net/landing?x=1" &&
    blk.noDot &&
    !blk.clip,
  blk,
);
check(
  "ป้ายลอยในแถวแท็บมุมขวา 10 จุด ปุ่มอยู่ในป้ายครบ แถบยังสูง 120 และแทนที่ข้อความผิดพลาดเดิม",
  blk?.inRow && blk.right === 10 && blk.kidsIn && blk.h === 120 && !blk.err,
  blk,
);
await p.evaluate(() => {
  const S = window.__S;
  S.blocked = { ...S.blocked, popup: true };
  window.__push(structuredClone(S));
});
await p.waitForTimeout(100);
check(
  "หน้าเว็บขอเปิดหน้าต่างใหม่ ป้ายบอกว่ากันหน้าต่างใหม่",
  (await p.textContent(".bbar-block-t")) === "กันหน้าต่างใหม่ไป ads.example.net",
  await p.textContent(".bbar-block-t"),
);
await p.click("[data-browser-blocked-ext]");
await p.waitForTimeout(100);
check(
  "ปุ่มเปิดในเบราว์เซอร์ของป้าย ส่ง jav_browser_open_external ไม่ส่งลิงก์ ให้ฝั่ง Rust ใช้ลิงก์ที่ถูกกัน",
  JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_open_external", { url: null }]),
  await lastCall(),
);
await p.click("[data-browser-allow]");
await p.waitForTimeout(150);
check(
  "ปุ่มอนุญาตเว็บนี้ ส่ง jav_browser_allow_blocked แล้วป้ายหาย",
  JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_allow_blocked", {}]) &&
    (await p.$("[data-browser-blocked]")) === null,
  await lastCall(),
);
await p.evaluate(() => {
  const S = window.__S;
  S.blocked = { url: "https://b.example/", host: "b.example", tab: S.active, popup: false };
  window.__push(structuredClone(S));
});
await p.waitForTimeout(150);
await p.click("[data-browser-blocked-x]");
await p.waitForTimeout(150);
check(
  "กากบาทปิดป้าย ส่ง jav_browser_dismiss_blocked แล้วป้ายหาย",
  JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_dismiss_blocked", {}]) &&
    (await p.$("[data-browser-blocked]")) === null,
  await lastCall(),
);
await p.click("[data-browser-external]");
await p.waitForTimeout(100);
const extUrl = await p.evaluate(() => window.__S.tabs.find((t) => t.label === window.__S.active)?.url);
check(
  "ปุ่มเปิดหน้านี้ในเบราว์เซอร์จริงที่แถวปุ่ม ส่งลิงก์ของแท็บที่เลือก",
  JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_open_external", { url: extUrl }]),
  [await lastCall(), extUrl],
);

// ---------- แถวเครื่องมือของเรื่อง (BUGS ข้อ 584.12) ----------
const hello = await p.evaluate(() => window.__emits.some((e) => e[0] === "jav-web-hello"));
check("584.12 แถบเพิ่งเปิดถามสถานะจากหน้าต่างโปรแกรม (jav-web-hello)", hello);
const idle = await p.evaluate(() => document.querySelector("[data-web-tools]")?.textContent.trim());
check(
  "584.12 ไม่ได้เปิดมาจากเรื่องไหน แถวเครื่องมือบอกวิธีให้ปุ่มขึ้น ไม่มีปุ่มค้าง",
  !!idle?.startsWith("เปิดจากเรื่องในชั้นวาง") && !(await p.$("[data-web-grab]")),
  idle,
);
await p.evaluate(() => window.__pushTools({ code: "SDDE-484", busy: false, sniping: false, msg: null, pick: null }));
await p.waitForTimeout(100);
const tl = await p.evaluate(() => ({
  code: document.querySelector("[data-web-tools]")?.dataset.webTools,
  grab: document.querySelector("[data-web-grab]")?.textContent.trim(),
  main: document.querySelector("[data-web-grab]")?.className.includes("btn-main"),
  region: document.querySelector("[data-web-region]")?.textContent.trim(),
  h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height),
}));
check(
  "584.12 เปิดจากเรื่อง แถวเครื่องมือขึ้นรหัส ปุ่มอ่านทั้งหน้าเป็นปุ่มหลัก และปุ่มลากกรอบ แถบยังสูง 120",
  tl.code === "SDDE-484" && tl.grab === "อ่านทั้งหน้า" && tl.main && tl.region === "ลากกรอบเลือกส่วน" && tl.h === 120,
  tl,
);
await p.click("[data-web-grab]");
await p.click("[data-web-region]");
const sent = await p.evaluate(() => window.__emits.filter((e) => e[0] === "jav-web-do").map((e) => e[1].action));
check("584.12 กดปุ่มในหน้าต่างเว็บ ส่งคำสั่ง grab กับ region ให้หน้าต่างโปรแกรม", sent.join() === "grab,region", sent);
await p.evaluate(() =>
  window.__pushTools({
    code: "SDDE-484",
    busy: false,
    sniping: false,
    msg: { kind: "ok", text: "บันทึกส่วนที่เลือกแล้ว" },
    pick: { text: "Shino Megumi Kurose Mei", links: ["Shino Megumi", "Kurose Mei"], imageUrl: "" },
  }),
);
await p.waitForTimeout(100);
const pk = await p.evaluate(() => ({
  pick: document.querySelector("[data-web-pick]")?.textContent,
  apply: [...document.querySelectorAll("[data-web-apply]")].map((b) => b.dataset.webApply),
  msg: document.querySelector("[data-web-msg]")?.textContent,
  h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height),
}));
check(
  "584.12 ลากกรอบแล้วขึ้นข้อความในกรอบกับปุ่มใส่เป็นช่องต่าง ๆ ไม่มีปุ่มลิงก์ปกเมื่อไม่มีรูป แถบยังสูง 120",
  pk.pick === "Shino Megumi Kurose Mei" &&
    pk.apply.join() === "actresses,title,studio" &&
    pk.msg === "บันทึกส่วนที่เลือกแล้ว" &&
    pk.h === 120,
  pk,
);
await p.click('[data-web-apply="actresses"]');
const ap = await p.evaluate(() => window.__emits.filter((e) => e[0] === "jav-web-do").at(-1)?.[1]);
check("584.12 กดใส่เป็นนักแสดง ส่งคำสั่ง apply ช่องนักแสดง", ap?.action === "apply" && ap.kind === "actresses", ap);
await p.evaluate(() => window.__pushTools(null));

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
if (process.env.SHOTS) {
  await p.evaluate(() => {
    const S = window.__S;
    S.tabs.splice(3);
    window.__push(structuredClone(S));
    document.querySelector("[data-browser-err]")?.remove();
  });
  await p.fill("[data-browser-url]", "https://www.javbus.com/ABF-387");
  await p.locator("body").click({ position: { x: 1000, y: 10 } });
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${process.env.SHOTS}/394.6-แถบเบราว์เซอร์.png` });
  await p.evaluate(() => {
    const S = window.__S;
    S.blocked = { url: "https://ads.example.net/landing", host: "ads.example.net", tab: S.active, popup: false };
    window.__push(structuredClone(S));
  });
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${process.env.SHOTS}/464.7-ป้ายลิงก์ถูกกัน.png` });
}
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
