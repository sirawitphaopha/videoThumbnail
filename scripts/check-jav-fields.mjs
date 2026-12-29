// หน้าตั้งค่า คลังหนังผู้ใหญ่ หัวข้อ เลือกเว็บต่อช่องข้อมูล วัดบนโปรแกรมจริง (BUGS ข้อ 954.1 966 968 970)
// ตรวจ ① หัวข้อมีปุ่ม ⓘ สองปุ่ม กล่องแรก แต่ละเว็บให้ข้อมูลอะไร 8 แถว มีแถวชื่อไฟล์รูป DMM กล่องสอง แต่ละเว็บค้นยังไง 7 แถว
//      กล่องอยู่ในจอทั้งกล่อง เนื้อยาวเลื่อนในกล่องได้ ② ช่องเลือกตัวแปลงชื่อกว้าง 240 ขอบขวาตรงกับสวิตช์ในหัวข้อเดียวกัน
// ④ ช่องเลือกเว็บมีเว็บครบตามฝั่ง Rust และกางแล้วอยู่ในจอ
// ③ สวิตช์แยกแท็บตามเว็บมีครบ ตรงกับค่าตั้ง javWebTabPerJob กดแล้วค่าตั้งเปลี่ยนจริง แล้วคืนค่าเดิม
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · หน้าต่าง 1280 × 800 · เปลี่ยนค่าตั้งแยกแท็บชั่วคราวแล้วคืนค่าเดิมเสมอ
import { readFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const nav = (t) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(t)}))?.click(); return 1;`,
  );
const perJob = () =>
  q(`return (await window.__TAURI_INTERNALS__.invoke("get_settings")).settings.javWebTabPerJob ?? true;`);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const before = await perJob();
try {
  await nav("ตั้งค่า");
  // โปรแกรมเพิ่งโหลดหน้าใหม่ หน้าตั้งค่าขึ้นช้ากว่าครึ่งวินาที
  for (
    let i = 0;
    i < 60 && !(await q(`return !!document.querySelector('[data-setnav="adult"]')?.getClientRects().length;`));
    i++
  )
    await sleep(150);
  await c.setNav("adult");
  await sleep(1200);
  await q(`document.querySelector("[data-jav-fields]")?.scrollIntoView({ block: "start" }); return 1;`);
  await sleep(300);

  // ① กล่อง ⓘ สองกล่อง
  const tipOf = async (n) => {
    await q(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return 1;`);
    await sleep(250);
    await q(`document.querySelectorAll("[data-jav-fields] h3 button")[${n}]?.click(); return 1;`);
    await sleep(500);
    return q(`
      const b = document.querySelector(".infotip");
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const rows = [...b.querySelectorAll("b, strong")].map((x) => x.textContent.trim());
      return { head: b.querySelector(".tiph")?.textContent.trim() ?? "", top: r.top, bottom: r.bottom, h: innerHeight,
        scroll: b.scrollHeight > b.clientHeight ? getComputedStyle(b).overflowY : "พอดี", text: b.innerText, rows };`);
  };
  const btns = await q(`return document.querySelectorAll("[data-jav-fields] h3 button").length;`);
  check("หัวข้อ เลือกเว็บต่อช่องข้อมูล มีปุ่ม ⓘ สองปุ่ม", btns === 2, `${btns} ปุ่ม`);
  const sites = await tipOf(0);
  check("กล่องแรกชื่อ แต่ละเว็บให้ข้อมูลอะไร", sites?.head === "แต่ละเว็บให้ข้อมูลอะไร", sites?.head);
  const siteRows = ["FANZA", "r18.dev", "libredmm", "Jav321", "JavLibrary", "minnano-av", "Javinizer", "ชื่อไฟล์รูป DMM"];
  const missS = siteRows.filter((w) => !sites?.text.includes(w));
  check("กล่องแรกมีครบ 8 แถว รวมแถวชื่อไฟล์รูป DMM", missS.length === 0, missS.join(" "));
  check("แถวชื่อไฟล์รูปบอกว่าแปลงเป็นเฮปเบิร์นแล้วใช้แบ่งกับสลับชื่อ", /เฮปเบิร์น/.test(sites?.text) && /natume/.test(sites?.text), "");
  check(
    "กล่องแรกอยู่ในจอทั้งกล่อง เนื้อยาวเลื่อนในกล่องได้",
    sites && sites.top >= 0 && sites.bottom <= sites.h && (sites.scroll === "พอดี" || sites.scroll === "auto"),
    sites ? `บน ${Math.round(sites.top)} ล่าง ${Math.round(sites.bottom)} จอ ${sites.h} · ${sites.scroll}` : "ไม่เปิด",
  );
  const search = await tipOf(1);
  check("กล่องสองชื่อ แต่ละเว็บค้นยังไง", search?.head === "แต่ละเว็บค้นยังไง", search?.head);
  const missQ = ["FANZA", "r18.dev", "libredmm", "Jav321", "JavLibrary", "minnano-av", "ไม่ดึง"].filter(
    (w) => !search?.text.includes(w),
  );
  check("กล่องสองมีครบ 7 แถว", missQ.length === 0, missQ.join(" "));
  check(
    "กล่องสองอยู่ในจอทั้งกล่อง",
    search && search.top >= 0 && search.bottom <= search.h,
    search ? `บน ${Math.round(search.top)} ล่าง ${Math.round(search.bottom)}` : "ไม่เปิด",
  );
  await q(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return 1;`);
  await sleep(300);

  // ② ช่องเลือกตัวแปลงชื่อ
  const w = await q(`
    const f = document.querySelector("[data-jav-name-reader] .setfield");
    const sw = document.querySelector("[data-jav-tab-per-job]")?.lastElementChild;
    if (!f) return null;
    const r = f.getBoundingClientRect(), d = f.firstElementChild.getBoundingClientRect();
    return { box: Math.round(r.width), drop: Math.round(d.width), right: Math.round(r.right), swRight: sw ? Math.round(sw.getBoundingClientRect().right) : null };`);
  check("ช่องเลือกตัวแปลงชื่อกว้าง 240 ดรอปดาวน์เต็มกล่อง", w?.box === 240 && w?.drop === 240, JSON.stringify(w));
  check("ขอบขวาช่องเลือกตรงกับขอบขวาสวิตช์ในหัวข้อเดียวกัน", w && w.right === w.swRight, w ? `${w.right} กับ ${w.swRight}` : "");

  // ④ ช่องเลือกเว็บมีเว็บครบเท่ากับ SITES ฝั่ง Rust กางแล้วอยู่ในจอ (BUGS ข้อ 1396.9)
  const rust = readFileSync("src-tauri/src/app/javmeta/merge.rs", "utf8").match(
    /pub const SITES[^[]*\[[^\]]*\] = \[([^\]]+)\]/,
  );
  const want = [...(rust?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  await c.click('[data-jav-field="title"] button.dd');
  await sleep(500);
  const list = await q(`
    const o = [...document.querySelectorAll('[role="option"]')].filter((e) => e.getClientRects().length);
    const r = o[0]?.closest('[role="listbox"]')?.getBoundingClientRect();
    return { names: o.map((e) => e.textContent.trim()), top: r?.top, bottom: r?.bottom, h: innerHeight };`);
  await c.key("Escape");
  await sleep(300);
  check(
    "ช่องเลือกเว็บมีเว็บครบตามฝั่ง Rust เรียงตรงกัน",
    want.length > 0 && JSON.stringify(list.names.slice(1)) === JSON.stringify(want),
    `${list.names.length - 1} กับ ${want.length} เว็บ`,
  );
  check(
    "รายการเว็บกางแล้วอยู่ในจอ",
    list.top >= 0 && list.bottom <= list.h,
    `บน ${list.top} ล่าง ${list.bottom} จอ ${list.h}`,
  );

  // ③ สวิตช์แยกแท็บตามเว็บ
  const sw0 = await q(`
    const r = document.querySelector("[data-jav-tab-per-job]");
    const b = r?.querySelector("[role=switch]");
    return r ? { label: r.querySelector(".lbl span")?.textContent.trim(), on: b?.getAttribute("aria-checked") ?? String(b?.checked) } : null;`);
  check("มีสวิตช์ แยกแท็บตามเว็บในหน้าต่างเว็บ", sw0?.label === "แยกแท็บตามเว็บในหน้าต่างเว็บ", sw0?.label);
  check("สวิตช์ตรงกับค่าตั้งตอนนี้", sw0 && sw0.on === String(before), `สวิตช์ ${sw0?.on} ค่าตั้ง ${before}`);
  await q(`document.querySelector("[data-jav-tab-per-job]")?.querySelector("[role=switch]")?.click(); return 1;`);
  await sleep(800);
  const after = await perJob();
  check("กดสวิตช์แล้วค่าตั้ง javWebTabPerJob เปลี่ยนจริง", after === !before, `${before} → ${after}`);
} finally {
  // คืนค่าตั้งเดิมทุกทางออก กดสวิตช์บนจอ ค่าบนจอกับค่าในเครื่องจะตรงกัน · เดิมเรียกคำสั่งบันทึกตรง จอค้างค่าเก่า รอบถัดไปแดง (BUGS ข้อ 970)
  if ((await perJob().catch(() => before)) !== before) {
    await q(`document.querySelector("[data-jav-tab-per-job] [role=switch]")?.click(); return 1;`);
    await sleep(800);
  }
  if ((await perJob().catch(() => before)) !== before)
    await q(
      `await window.__TAURI_INTERNALS__.invoke("set_settings", { patch: { javWebTabPerJob: ${before} } }); return 1;`,
    );
  await c.send("Emulation.clearDeviceMetricsOverride");
}
const end = await perJob();
const shown = await q(
  `return document.querySelector("[data-jav-tab-per-job] [role=switch]")?.getAttribute("aria-checked");`,
);
check(
  "คืนค่าตั้งแยกแท็บเป็นค่าเดิม และสวิตช์บนจอตรงกับค่าในเครื่อง",
  end === before && shown === String(before),
  `ค่าตั้ง ${end} สวิตช์ ${shown}`,
);
const bad = results.filter((x) => !x).length;
console.log(`\n${bad ? "❌" : "✅"} ผ่าน ${results.length - bad} จาก ${results.length} ข้อ`);
process.exit(bad ? 1 : 0);
