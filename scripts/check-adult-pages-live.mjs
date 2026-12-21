// ตัวตรวจหน้าย่อยตารางแท็กของหัวข้อคลังหนังผู้ใหญ่ ในโปรแกรมจริง (BUGS ข้อ 715.2) · ไม่แก้ค่าตั้ง
// ใช้: เปิดโปรแกรมด้วย scripts/dev-app.ps1 -Front ก่อน แล้ว node scripts/check-adult-pages-live.mjs [--shot]  · --shot ถ่ายภาพลง test-media/ภาพลอง
import { mkdirSync, writeFileSync } from "fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect(),
  js = (s) => c.evaluate(`(async () => { ${s} })()`),
  shot = process.argv.includes("--shot");
let pass = 0,
  fail = 0;
const check = (n, ok, got) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${n}${got === undefined ? "" : "  " + JSON.stringify(got)}`);
};
const snap = async (n) => {
  if (!shot) return;
  mkdirSync("test-media/ภาพลอง", { recursive: true });
  const r = await c.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`test-media/ภาพลอง/${n}.png`, Buffer.from(r.data, "base64"));
};
const tab = (t) =>
  js(
    `[...document.querySelectorAll("[data-adult-tabs] button")].filter((b) => b.offsetParent).find((b) => b.textContent.trim() === ${JSON.stringify(t)}).click(); return 1;`,
  );
const seen = (s) => js(`const e = document.querySelector(${JSON.stringify(s)}); return !!e && !!e.offsetParent;`);
await js(
  `[...document.querySelectorAll("[data-navlist] button.nav")].find((b) => b.querySelector(".navtxt").textContent.trim() === "ตั้งค่า").click(); return 1;`,
);
await sleep(500);
await js(`document.querySelector('[data-setnav="adult"]').click(); return 1;`);
await sleep(700);
await tab("ตารางแท็ก");
await sleep(700);
await js(`document.querySelector("[data-settingsscroll]").scrollTop = 0; return 1;`);
await tab("ตั้งค่าคลัง");
await sleep(300);
check(
  "เปิดหัวข้อมา เห็นการตั้งค่าคลัง ไม่มีตารางแท็กต่อท้าย",
  (await seen("[data-jav-cache]")) && !(await seen("[data-jav-tags-table]")),
);
const fit = () =>
  js(
    `const s = [...document.querySelectorAll("[data-adult-tabs]")].find((e) => e.offsetParent), h = s.closest("h3"), r = s.getBoundingClientRect(), q = h.getBoundingClientRect(), t = h.firstElementChild.getBoundingClientRect(); return { ปุ่ม: s.querySelectorAll("button").length, ในหัว: r.top >= q.top - 1 && r.bottom <= q.bottom + 1 && r.right <= q.right + 1, ไม่ทับชื่อ: r.left > t.right, สูงหัว: Math.round(q.height), ตัดคำ: [...s.querySelectorAll("button")].some((b) => b.scrollWidth > b.clientWidth + 1) };`,
  );
const f1 = await fit();
check("ปุ่มสลับอยู่ในหัวหัวข้อ ไม่ทับชื่อ ไม่โดนตัด", f1.ปุ่ม === 2 && f1.ในหัว && f1.ไม่ทับชื่อ && !f1.ตัดคำ, f1);
await snap("715-หน้าตั้งค่าคลัง");
await js(`document.querySelector("[data-settingsscroll]").scrollTop = 400; return 1;`);
await sleep(200);
await tab("ตารางแท็ก");
await sleep(900);
const t = await js(
  `const r = document.querySelectorAll("[data-jav-tag-row], [data-jav-tag-far]").length, c = [...document.querySelectorAll("[data-settings] .setcard")].filter((e) => e.offsetParent).length; return { แถว: r, การ์ดที่เห็น: c, เลื่อน: document.querySelector("[data-settingsscroll]").scrollTop };`,
);
check("กดตารางแท็ก เห็นตารางอย่างเดียว เริ่มจากบนสุด แถวครบ", t.แถว >= 150 && t.การ์ดที่เห็น === 1 && t.เลื่อน === 0, t);
await snap("715-ตารางแท็ก");
const f2 = await fit();
check("หัวหน้าตารางแท็กสูงเท่าหน้าตั้งค่าคลัง", f2.สูงหัว === f1.สูงหัว && f2.ไม่ทับชื่อ, f2);
const ln = await js(
  `const bad = [...document.querySelectorAll("[data-jav-tag-row]")].filter((r) => { const b = [...r.children].map((d) => Math.round(d.getBoundingClientRect().bottom)); return Math.max(...b) - Math.min(...b) > 1; }).length, w = document.querySelector("[data-jav-tag-quality-switch]"); return { แถวที่เส้นไม่ตรง: bad, ชื่อสวิตช์: w.querySelector(".lbl span")?.textContent ?? "" };`,
);
check("เส้นแบ่งแถวตรงกันทุกช่อง สวิตช์มีชื่อบอก", ln.แถวที่เส้นไม่ตรง === 0 && ln.ชื่อสวิตช์.length > 5, ln);
const gap = await js(
  `const R = (s) => document.querySelector(s).getBoundingClientRect(), h = R("[data-jav-tags] > h3"), d = R("[data-jav-tags] > .small"), r = R("[data-jav-tag-quality-switch]"), l = R("[data-jav-tag-quality-switch] .lbl"), b = R("[data-tag-bar] .tagbar-row"); return [d.top - h.bottom, r.top - d.bottom, l.top - r.top, b.top - l.bottom].map((x) => Math.round(x));`,
);
check(
  "ช่องว่างใต้หัวหัวข้อ รอบคำอธิบาย และเหนือช่องค้นหา ไม่เกิน 10 จุดทุกช่วง (BUGS ข้อ 719.5)",
  gap.every((x) => x >= 4 && x <= 10),
  gap,
);
const near = await js(
  `const w = document.querySelector("[data-jav-tag-quality-switch]"), l = w.querySelector(".lbl").getBoundingClientRect(), b = w.querySelector("[role=switch], button").getBoundingClientRect(); return Math.round(b.left - l.right);`,
);
check("สวิตช์ซ่อนแท็กคุณภาพอยู่ติดข้อความ (BUGS ข้อ 719.8)", near >= 8 && near <= 30, near);
await js(`const s = document.querySelector("[data-settingsscroll]"); s.scrollTop = s.scrollHeight / 2; return 1;`);
await sleep(300);
const st = await js(
  `const s = [...document.querySelectorAll("[data-adult-tabs]")].find((e) => e.offsetParent).getBoundingClientRect(), b = document.querySelector("[data-settingsscroll]").getBoundingClientRect(), e = document.elementFromPoint(s.left + s.width / 4, s.top + s.height / 2); return { ห่างขอบบน: Math.round(s.top - b.top), กดได้: !!e?.closest("[data-adult-tabs]"), เลื่อน: document.querySelector("[data-settingsscroll]").scrollTop };`,
);
check("เลื่อนกลางตาราง ปุ่มสลับยังติดบนจอและกดได้", st.ห่างขอบบน >= 0 && st.ห่างขอบบน < 20 && st.กดได้ && st.เลื่อน > 500, st);
await snap("715-ตารางแท็ก-เลื่อนลง");
// ออกแล้วเข้าใหม่ อยู่บนสุดทุกครั้ง (BUGS ข้อ 719.2)
const TOP = () => js(`return Math.round(document.querySelector("[data-settingsscroll]").scrollTop);`),
  down = () => js(`document.querySelector("[data-settingsscroll]").scrollTop = 2500; return 1;`),
  NAV = (n) =>
    js(
      `[...document.querySelectorAll("[data-navlist] button.nav")].find((b) => b.querySelector(".navtxt").textContent.trim() === "${n}").click(); return 1;`,
    );
const tops = [];
await tab("ตั้งค่าคลัง");
await sleep(300);
await tab("ตารางแท็ก");
await sleep(600);
tops.push(["สลับหน้าย่อย", await TOP()]);
await down();
await sleep(200);
await js(`document.querySelector('[data-setnav="tone"]').click(); return 1;`);
await sleep(400);
await js(`document.querySelector('[data-setnav="adult"]').click(); return 1;`);
await sleep(700);
tops.push(["หัวข้ออื่น", await TOP()]);
await down();
await sleep(200);
await NAV("บิตเรต");
await sleep(400);
await NAV("ตั้งค่า");
await sleep(700);
tops.push(["เมนูอื่น", await TOP()]);
check(
  "ออกจากหน้านี้สามทางแล้วเข้าใหม่ อยู่บนสุดทุกครั้ง และยังเป็นตารางแท็ก",
  tops.every((x) => x[1] === 0) && (await seen("[data-jav-tags-table]")),
  tops,
);

// แถบเครื่องมือ (BUGS ข้อ 719)
const Q = (t) =>
  js(
    `const e = document.querySelector('[aria-label="ค้นหาแท็ก"]'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(e, ${JSON.stringify(t)}); e.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 250)); return { แถว: [...document.querySelectorAll("[data-jav-tag-row], [data-jav-tag-far]")].map((x) => x.dataset.javTagRow ?? x.dataset.javTagFar), ระบาย: document.querySelectorAll("[data-jav-tags-table] .hl").length, แป้น: document.querySelector("[data-tag-bar] .swap")?.textContent ?? "", สรุป: document.querySelector("[data-tag-sum]").textContent };`,
  );
const s1 = await Q("ไวเบรเตอร์"),
  s2 = await Q("中出し"),
  s3 = await Q("ของเล่น"),
  s4 = await Q("cum in"),
  s5 = await Q("ินืกฟเำ"),
  s6 = await Q("zzqqx");
check(
  "ค้นด้วยความหมายไทย คำญี่ปุ่น ชื่ออังกฤษสองคำ เจอถูกตัวและระบายสี",
  s1.แถว.includes("Vibrator") &&
    s2.แถว.includes("Creampie") &&
    s4.แถว.includes("Cum in Mouth") &&
    [s1, s2, s4].every((x) => x.ระบาย > 0 && x.แถว.length < 12),
  [s1.แถว, s2.แถว, s4.แถว, s4.สรุป],
);
check("พิมพ์ของเล่น เจอแท็กอุปกรณ์", s3.แถว.includes("Sex Toys"), s3.แถว.length);
check("ลืมสลับแป้น แปลงให้และบอกคำที่ค้นจริง", s5.แถว.length > 0 && s5.แป้น.includes("ค้นว่า"), [s5.แถว.slice(0, 3), s5.แป้น]);
const em = await js(
  `return { ว่าง: !!document.querySelector("[data-tag-empty]"), สร้าง: document.querySelector("[data-tag-make]")?.textContent ?? "" };`,
);
check("ค้นไม่เจอ บอกและมีปุ่มสร้างแท็กชื่อนั้น", s6.แถว.length === 0 && em.ว่าง && em.สร้าง.includes("zzqqx"), em);
await snap("719-ค้นไม่เจอ");
await Q("ญี่ปุ่น");
await snap("719-ค้นหา");
await js(`document.querySelector('[data-tag-bar] .clr').click(); return 1;`);
await sleep(400);
// ปุ่มหมวด กดแล้วหมวดนั้นอยู่ใต้หัวที่ตรึงพอดี
const jumps = await js(
  `const out = [], sc = document.querySelector("[data-settingsscroll]"); for (const b of [...document.querySelectorAll("[data-tag-jump]")].filter((x) => x.getAttribute("aria-disabled") !== "true")) { const id = b.dataset.tagJump; b.click(); await new Promise((r) => setTimeout(r, 850)); const a = document.querySelector('[data-tag-anchor="' + id + '"]').getBoundingClientRect(), h = document.querySelector("[data-jav-tags-table] thead th").getBoundingClientRect(), end = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2; out.push([id, Math.round(a.top - h.bottom), end, document.querySelector(".tagjump.on")?.dataset.tagJump === id]); } return out;`,
);
check(
  "กดปุ่มหมวดทุกปุ่ม เลื่อนไปหมวดนั้นใต้หัวตาราง ปุ่มเข้มตรงหมวด",
  jumps.length >= 8 && jumps.every(([, d, end, on]) => on && (Math.abs(d) <= 3 || (end && d >= 0))),
  jumps,
);
await js(
  `const sc = document.querySelector("[data-settingsscroll]"); sc.dispatchEvent(new WheelEvent("wheel")); const a = document.querySelector('[data-tag-anchor="รูปร่าง"]'); sc.scrollTop += a.getBoundingClientRect().top - 420; return 1;`,
);
await sleep(300);
const spy1 = await js(`return document.querySelector(".tagjump.on")?.dataset.tagJump;`);
await js(`const sc = document.querySelector("[data-settingsscroll]"); sc.scrollTop += 500; return 1;`);
await sleep(300);
const spy2 = await js(`return document.querySelector(".tagjump.on")?.dataset.tagJump;`);
check("เลื่อนเอง ปุ่มหมวดเข้มตามหมวดที่กำลังดู", spy1 === "อุปกรณ์และแนวเฉพาะ" && spy2 === "รูปร่าง", [spy1, spy2]);
// เลื่อนกระโดดแล้วไม่เห็นแถวว่าง · สลับแท็บเร็ว (BUGS ข้อ 719.7)
const far = await js(
  `const sc = document.querySelector("[data-settingsscroll]"), out = []; for (const f of [0.9, 0.2, 0.6, 0]) { sc.scrollTop = (sc.scrollHeight - sc.clientHeight) * f; await new Promise((r) => requestAnimationFrame(() => { const h = new MessageChannel(); h.port1.onmessage = r; h.port2.postMessage(0); })); const q = sc.getBoundingClientRect(); out.push([...document.querySelectorAll("[data-jav-tag-far]")].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > q.top + 160 && r.top < q.bottom - 1; }).length); await new Promise((r) => setTimeout(r, 250)); } return out;`,
);
check(
  "เลื่อนกระโดดสี่ที่ ไม่เห็นแถวว่าง",
  far.every((x) => x === 0),
  far,
);
const sw = [];
for (let i = 0; i < 4; i++) {
  await tab("ตั้งค่าคลัง");
  await sleep(400);
  sw.push(
    await js(
      `const b = [...document.querySelectorAll("[data-adult-tabs] button")].filter((b) => b.offsetParent).find((b) => b.textContent.trim() === "ตารางแท็ก"), t0 = performance.now(); b.click(); await new Promise((r) => requestAnimationFrame(() => { const h = new MessageChannel(); h.port1.onmessage = r; h.port2.postMessage(0); })); return Math.round(performance.now() - t0);`,
    ),
  );
  await sleep(400);
}
check("สลับมาตารางแท็ก ตารางเดิมไม่ถูกสร้างใหม่ ขึ้นจอไม่เกิน 130 ms ในโหมดพัฒนา", Math.max(...sw) <= 130, sw);
// สลับแท็บตอนเลื่อนค้างกลางตาราง หน้ากลับบนสุดโดยแถบเลื่อนไม่โผล่เหมือนมีคนเลื่อน (BUGS ข้อ 719.9)
await js(`const s = document.querySelector("[data-settingsscroll]"); s.scrollTop = 2000; return 1;`);
await sleep(2600);
const bar = [];
for (const t2 of ["ตั้งค่าคลัง", "ตารางแท็ก"]) {
  await tab(t2);
  bar.push(
    await js(
      `let m = 0; for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 50)); m = Math.max(m, ...[...document.querySelectorAll(".ovthumb:not(.ovthumb-h)")].map((e) => +getComputedStyle(e).opacity)); } return [+m.toFixed(2), document.querySelector("[data-settingsscroll]").scrollTop];`,
    ),
  );
}
check(
  "สลับแท็บแล้วแถบเลื่อนไม่โผล่เอง",
  bar.every((x) => x[0] < 0.05 && x[1] === 0),
  bar,
);
// ตรึงสามชั้นต่อกันสนิท กดถึงทุกชิ้น
await js(`const s = document.querySelector("[data-settingsscroll]"); s.scrollTop = s.scrollHeight / 2; return 1;`);
await sleep(300);
const pin = await js(
  `const R = (s) => document.querySelector(s).getBoundingClientRect(), sc = R("[data-settingsscroll]"), h = R("[data-jav-tags] > h3"), b = R("[data-tag-bar]"), t = R("[data-jav-tags-table] thead th"), hit = (s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }; return { หัวถึงบนสุด: Math.round(h.top - sc.top), หัวกับแถบ: Math.round(b.top - h.bottom), แถบกับหัวตาราง: Math.round(t.top - b.bottom), กดถึง: [hit('[aria-label="ค้นหาแท็ก"]'), hit("[data-tag-jump]"), hit("[data-jav-tag-new-group]"), hit("[data-jav-tags] [data-adult-tabs] button")], สูงรวม: Math.round(t.bottom - sc.top), ล้นขวา: document.querySelector("[data-tag-bar]").scrollWidth > document.querySelector("[data-tag-bar]").clientWidth + 1 };`,
);
check(
  "เลื่อนแล้วหัวหัวข้อ แถบค้นหา หัวตาราง ตรึงต่อกันสนิท กดถึงทุกชิ้น",
  pin.หัวถึงบนสุด === 0 &&
    Math.abs(pin.หัวกับแถบ) <= 1 &&
    Math.abs(pin.แถบกับหัวตาราง) <= 2 &&
    pin.กดถึง.every(Boolean) &&
    !pin.ล้นขวา,
  pin,
);
await snap("719-ตารางแท็ก-ตรึง");
// ขึ้นสุด ลงสุด
const jb = await js(
  `const sc = document.querySelector("[data-settingsscroll]"), up = document.querySelector("[data-jav-tags] [data-jump-up]"), dn = document.querySelector("[data-jav-tags] [data-jump-down]"), out = []; dn.click(); await new Promise((r) => setTimeout(r, 900)); out.push(sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2, dn.dataset.show); up.click(); await new Promise((r) => setTimeout(r, 900)); out.push(sc.scrollTop === 0, up.dataset.show); sc.scrollTop = 1500; await new Promise((r) => setTimeout(r, 300)); const u = up.getBoundingClientRect(), l = [...document.querySelectorAll("[data-jav-tag-del]")].find((e) => { const r = e.getBoundingClientRect(); return r.top < u.bottom && r.bottom > u.top; })?.getBoundingClientRect(); out.push(up.contains(document.elementFromPoint(u.left + 20, u.top + 20)), l ? Math.round(l.right - u.left) : 0); return out;`,
);
check(
  "ปุ่มลงสุดกับขึ้นสุดพาไปถึงจริง ซ่อนปุ่มที่ไปต่อไม่ได้ ไม่บังปุ่มลบ",
  jb[0] && jb[1] === "false" && jb[2] && jb[3] === "false" && jb[4] && jb[5] <= 12,
  jb,
);
// รายการกว้างใกล้เคียงปุ่ม ไม่ยืดเต็มแถว (BUGS ข้อ 719.6)
const wd = await js(
  `const out = []; for (const b of document.querySelectorAll("[data-tag-bar] .dd")) { b.click(); await new Promise((r) => setTimeout(r, 350)); const m = document.querySelector("[role=listbox]"), q = m?.getBoundingClientRect(), r = b.getBoundingClientRect(); out.push(m ? [Math.round(r.width), Math.round(q.width), Math.round(q.left - r.left), [...m.querySelectorAll("[role=option]")].some((o) => o.scrollWidth > o.clientWidth + 1)] : null); b.click(); await new Promise((r) => setTimeout(r, 250)); } return out;`,
);
check(
  "รายการของดรอปดาวน์กว้างใกล้เคียงปุ่ม ข้อความไม่โดนตัด",
  wd.length === 2 && wd.every((x) => x && x[1] <= x[0] + 60 && Math.abs(x[2]) <= 1 && !x[3]),
  wd,
);
await js(`document.querySelectorAll("[data-tag-bar] .dd")[0].click(); return 1;`);
await sleep(350);
await snap("719-ตัวกรอง");
await js(`document.querySelectorAll("[data-tag-bar] .dd")[0].click(); return 1;`);
await sleep(250);
// ตัวกรองกับเรียง
const dd = async (label, text) => {
  await js(
    `document.querySelector('[data-tag-bar] [aria-label^="${label}"], [data-tag-bar] button[aria-label*="${label}"]')?.click(); return 1;`,
  );
  await sleep(300);
  const ok = await js(
    `const o = [...document.querySelectorAll("[role=option]")].find((e) => e.textContent.includes(${JSON.stringify(text)})); o?.click(); return !!o;`,
  );
  await sleep(400);
  return ok;
};
const f3 = await dd("แสดงแท็กแบบไหน", "ซ่อนจากตัวกรอง"),
  hid = await js(
    `return [...document.querySelectorAll("[data-jav-tag-row]")].map((r) => r.classList.contains("dim"));`,
  );
const n3 = await js(
  `return (await window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => (r.settings ?? r).javTags.groups.filter((g) => g.hidden).length));`,
);
check("กรองเฉพาะแท็กที่ซ่อน ตรงกับค่าตั้ง", f3 && hid.length === n3 && hid.every(Boolean), [hid.length, n3]);
const f4 = await dd("แสดงแท็กแบบไหน", "ทุกแท็ก");
check(
  "กางตัวกรองซ้ำตอนเลือกตัวท้ายอยู่ได้ กลับเป็นทุกแท็ก",
  f4 && (await js(`return document.querySelectorAll("[data-jav-tag-row], [data-jav-tag-far]").length;`)) === t.แถว,
);
await dd("เรียงแท็กในหมวด", "ชื่อ A");
const nm = await js(
  `const r = []; for (let e = document.querySelector("[data-jav-tags-cat]").nextElementSibling; e?.dataset.javTagRow ?? e?.dataset.javTagFar; e = e.nextElementSibling) r.push(e.dataset.javTagRow ?? e.dataset.javTagFar); return r;`,
);
check(
  "เรียงตามชื่อในหมวด",
  nm.length > 5 && nm.join() === [...nm].sort((a, b) => a.localeCompare(b)).join(),
  nm.slice(0, 4),
);
await dd("เรียงแท็กในหมวด", "หนังมาก");
// ซ่อนในแถว แล้วเลิกซ่อน ค่าตั้งกลับเหมือนเดิม
const hd = await js(
  `const G = async () => JSON.stringify(await window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => (r.settings ?? r).javTags.groups)), a = await G(), n = [...document.querySelectorAll("[data-jav-tag-row]:not(.dim)")].at(-1).dataset.javTagRow, B = () => document.querySelector('[data-jav-tag-hide="' + n + '"]'); B().click(); await new Promise((r) => setTimeout(r, 900)); const on = document.querySelector('[data-jav-tag-row="' + n + '"]').classList.contains("dim"), m = await G(); B().click(); await new Promise((r) => setTimeout(r, 900)); return [on, m !== a, (await G()) === a];`,
);
check("ปุ่มซ่อนในแถวใช้ได้ กดซ้ำแล้วค่าตั้งกลับเหมือนเดิม", hd.every(Boolean), hd);
await js(`document.querySelector("[data-settingsscroll]").scrollTop = 0; return 1;`);
await js(`document.querySelector("[data-jav-tag-new-group]").click(); return 1;`);
await sleep(500);
const dlg = await js(
  `return [...document.querySelectorAll("[role=dialog]")].filter((e) => e.offsetParent || e.getClientRects().length).length;`,
);
check("กดสร้างแท็กใหม่ หน้าต่างเปิดจากหน้าย่อยได้", dlg === 1, dlg);
await c.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await sleep(400);
await tab("ตั้งค่าคลัง");
await sleep(200);
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
