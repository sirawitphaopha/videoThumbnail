// ลองช่องค้นหา การเลือกช่วง และกล่องเลือกโฟลเดอร์ ในโปรแกรมจริง (BUGS ข้อ 1447) ไม่ถามเว็บ ไม่บันทึก ไม่เปิดกล่องของ Windows จริง
// คำสั่งเปิดกล่องถูกกักไว้ก่อนถึงโปรแกรม นับว่าถูกเรียกกี่ครั้ง แล้วตอบแทนว่ากดยกเลิก
// ใช้ node scripts/check-jav-find-live.mjs · ตั้ง SHOT=โฟลเดอร์ เก็บภาพแถวบนของหน้าต่าง
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect(),
  ev = (js) => c.evaluate(js),
  q = JSON.stringify;
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${typeof got === "string" ? got : q(got)}`);
};
const until = async (js, ms = 8000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await ev(js).catch(() => false)) return true;
  return false;
};
const esc = async () => {
  for (const type of ["keyDown", "keyUp"])
    await c.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(300);
};
const ROWS = `[...document.querySelectorAll(".jbatch-tbl tbody tr[data-jav-row]")]`;
const count = () => ev(`${ROWS}.length`);
const text = (sel) => ev(`document.querySelector(${q(sel)})?.innerText.replace(/\\s+/g, " ") ?? ""`);
/** เลือกอยู่กี่เรื่อง อยู่นอกผลค้นกี่เรื่อง */
const picked = async () => (await text("[data-jav-picked]")).replaceAll(",", "").match(/\d+/g).map(Number);
const type = async (s) => {
  await ev(`(() => { const i = document.querySelector(".jbatch-top .search input"); i.focus(); i.select(); })()`);
  await c.send("Input.insertText", { text: s });
  await sleep(350);
};
/** จอเล็กแถวล่างยังไม่วาด เลื่อนไปหาก่อนกด */
const pick = async (i, shiftKey = false) => {
  await ev(`${ROWS}[${i}].scrollIntoView({ block: "center" })`);
  await until(`!!${ROWS}[${i}].querySelector("[data-jav-pick]")`, 2000);
  await ev(
    `${ROWS}[${i}].querySelector("[data-jav-pick]").dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: ${shiftKey} }))`,
  );
  await sleep(200);
};
/** ถามทุกแถว เลื่อนให้วาดก่อนทีละแถว */
const each = async (js) => {
  const out = [];
  for (let i = 0, n = await count(); i < n; i++) {
    await ev(`${ROWS}[${i}].scrollIntoView({ block: "center" })`);
    await until(`!!${ROWS}[${i}].querySelector("[data-jav-pick]")`, 2000);
    out.push(await ev(`((r) => ${js})(${ROWS}[${i}])`));
  }
  return out;
};
const head = () => ev(`document.querySelector("[data-jav-allpick]").click()`).then(() => sleep(200));
const shot = async (name) => {
  if (!process.env.SHOT) return;
  const [x, y, width, height] = await ev(
    `(() => { const r = document.querySelector(".jbatch-top").closest(".dlg").getBoundingClientRect(); return [r.left, r.top, r.width, Math.min(r.height, 420)]; })()`,
  );
  const { data } = await c.send("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 1 } });
  writeFileSync(`${process.env.SHOT}/${name}.png`, Buffer.from(data, "base64"));
};

try {
  await ev(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
  await until(`!!document.querySelector("[data-jav-open-batch]")`);
  await ev(`document.querySelector("[data-jav-open-batch]").click()`);
  await until(`${ROWS}.length > 5`);
  await sleep(600);
  if (await ev(`document.querySelectorAll(".dlg-back").length > 1`)) await esc();

  const all = await count();
  // เรื่องที่มีข้อมูลแล้วกับยังไม่มี จากคลังจริง เอาแค่รหัส
  const lib = await ev(
    `window.__TAURI_INTERNALS__.invoke("jav_meta_list").then((l) => l.map((x) => x.code).filter(Boolean))`,
  );
  const codes = [...new Set(lib)].filter((x) => /^[A-Z]+-\d+$/.test(x)).slice(0, 5);
  check("มีรหัสในคลังให้ลอง", codes.length === 5, codes.length);
  await type(codes.join("\n"));
  const n = await count(),
    shown = await each(`r.querySelector("td input")?.value ?? ""`);
  check(
    "วางห้ารหัสคนละบรรทัด ตารางเหลือเฉพาะห้ารหัสนั้น",
    n >= 5 && codes.every((x) => shown.includes(x)) && shown.every((x) => codes.includes(x)),
    n,
  );
  await shot("ค้นห้ารหัส");
  await ev(`document.querySelector("[data-jav-pick-found]").click()`);
  await sleep(200);
  const only = await picked();
  check("กดเลือกเฉพาะที่เจอ เรื่องอื่นไม่ถูกเลือก", only.length === 1 && only[0] >= 1 && only[0] <= n, only);
  await type(`${codes[0]} ZZZZ-99999`);
  check("บอกรหัสที่ไม่มีในตาราง", (await text("[data-jav-lost]")).includes("ZZZZ-99999"), await text("[data-jav-lost]"));
  await shot("รหัสที่ไม่มี");
  await type("ไม่มีเรื่องนี้แน่นอน");
  check("ไม่เจอเลย บอกว่าเจอ 0 เรื่อง", (await count()) === 0 && (await text("[data-jav-found]")).includes("เจอ 0 เรื่อง"));
  await ev(`document.querySelector(".jbatch-top .clr").click()`);
  await sleep(400);
  check("ล้างคำค้นแล้วตารางกลับมาครบ", (await count()) === all, [all, await count()]);
  check("ล้างคำค้นแล้วแถวบนจอวาดแล้ว", await ev(`!${ROWS}[0].hasAttribute("data-far")`));

  // ช่วงที่มีทั้งเรื่องที่มีข้อมูลแล้วกับยังไม่มี หาจากคลังจริง สี่แถวติดกัน หัวกับท้ายยังไม่มีข้อมูล
  const mix = await ev(`(async () => {
    const I = window.__TAURI_INTERNALS__.invoke, movies = (await I("get_library")).movies;
    const has = new Set((await I("jav_meta_list")).map((x) => x.movieId));
    const free = movies.filter((m) => !has.has(m.id) && m.duration > 1800);
    const got = await I("jav_parse_codes", { filenames: free.map((m) => m.name + "." + m.ext) });
    return [...new Set(got.filter((x) => x.confidence !== "none").map((x) => x.code))].slice(0, 6);
  })()`);
  await type([...codes, ...mix].join(" "));
  const has = await each(`!!r.querySelector("[data-jav-source]")`),
    first = has.indexOf(false),
    last = has.lastIndexOf(false),
    done = has.indexOf(true);
  check("ช่วงที่ลองมีทั้งเรื่องที่มีข้อมูลและไม่มี", first >= 0 && last > first && done >= 0, has);
  const span = async (from, to) => {
    if ((await picked())[0]) await head();
    await pick(from);
    await pick(to, true);
    return each(`r.querySelector("[data-jav-pick]").ariaChecked === "true"`);
  };
  const skip = await span(first, last);
  check("Shift ปลายที่ยังไม่มีข้อมูล ข้ามเรื่องที่มีข้อมูลแล้ว", q(skip) === q(has.map((h, i) => !h && i >= first && i <= last)), skip);
  const whole = await span(first, done);
  const [lo, hi] = [Math.min(first, done), Math.max(first, done)];
  check("Shift ปลายที่มีข้อมูลแล้ว เลือกครบทั้งช่วง", q(whole) === q(has.map((_, i) => i >= lo && i <= hi)), whole);
  await head();
  await type("a");
  const some = await count();
  await head();
  const seen = await picked();
  check("หัวตารางตอนค้นอยู่ เลือกเฉพาะแถวที่เห็น", some < all && seen.length === 1 && seen[0] > 0 && seen[0] <= some, [
    some,
    ...seen,
  ]);
  await head();
  await ev(`document.querySelector(".jbatch-top .clr").click()`);
  await sleep(200);
} finally {
  await esc();
  await esc();
}

// กล่องของ Windows · กักคำสั่งเปิดกล่องไว้ก่อนถึงโปรแกรม แล้วตอบแทนว่ากดยกเลิก
const held = [];
c.on("Fetch.requestPaused", (e) => held.push(e));
await c.send("Fetch.enable", { patterns: [{ urlPattern: "*ipc.localhost/plugin*dialog*" }] });
const cancel = async () => {
  for (const e of held.splice(0))
    await c.send("Fetch.fulfillRequest", {
      requestId: e.requestId,
      responseCode: 200,
      responseHeaders: [
        { name: "Access-Control-Allow-Origin", value: "*" },
        { name: "Access-Control-Allow-Headers", value: "*" },
        { name: "Access-Control-Expose-Headers", value: "Tauri-Response" },
        { name: "Tauri-Response", value: "ok" },
        { name: "Content-Type", value: "application/json" },
      ],
      body: Buffer.from("null").toString("base64"),
    });
  await sleep(300);
};
try {
  // ลองกักด้วยคำสั่งที่ไม่เปิดกล่องก่อน กักไม่ได้ห้ามกดปุ่ม ไม่งั้นกล่องจริงค้างบนจอ
  await ev(`void window.__TAURI_INTERNALS__.invoke("plugin:dialog|check", {}).catch(() => {})`);
  await sleep(300);
  if (!held.length) throw new Error("กักคำสั่งเปิดกล่องไม่ได้ หยุดก่อนกดปุ่ม");
  await cancel();
  await ev(`document.querySelector('button.nav[data-nav="settings"]').click()`);
  await sleep(500);
  const ADD = `[...document.querySelectorAll('[data-pageslot="settings"] button')].find((b) => b.innerText.includes("เพิ่มโฟลเดอร์"))`;
  const opens = () => held.filter((e) => e.request.method === "POST").length;
  check("หาปุ่มเพิ่มโฟลเดอร์เจอ", await ev(`!!${ADD}`));
  for (let i = 0; i < 3; i++) await ev(`${ADD}.click()`);
  await sleep(500);
  check("กดเพิ่มโฟลเดอร์สามครั้งรัว เปิดกล่องเดียว", opens() === 1, opens());
  await cancel();
  await ev(`${ADD}.click()`);
  await sleep(400);
  check("ปิดกล่องแล้วกดใหม่ เปิดได้อีก", opens() === 1, opens());
} finally {
  await cancel();
  await c.send("Fetch.disable");
  await ev(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านครบ");
process.exit(bad ? 1 : 0);
