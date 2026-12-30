// ชิ้นส่วนหน้าจอที่ปิดแล้วต้องไม่ค้างในแรม ไล่ทุกเมนู ทุกหัวข้อตั้งค่า รายการที่กาง เมนูคลิกขวา และหน้าต่างซ้อน ในโปรแกรมจริง (BUGS ข้อ 1425)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-leaks-live.mjs [--each] [--only=<ชื่อ>] [--who]
// รายชื่อหน้ากับหัวข้ออ่านจากเมนูจริง หน้าใหม่จึงเข้ามาเอง · รอบปกติวนครบทุกที่แล้วนับทีเดียว ตกแล้วไล่ทีละที่ให้เองว่าที่ไหนรั่ว
// --each ไล่ทีละที่ตั้งแต่แรก · --who บอกด้วยว่าใครถือของที่ค้าง · เปิดดูอย่างเดียว ไม่บันทึกและไม่ออกเน็ต
import { connect, sleep } from "./lib/cdp-client.mjs";
import { holders } from "./lib/leak-holders.mjs";

const args = process.argv.slice(2),
  only = args.find((a) => a.startsWith("--only="))?.slice(7);
/** ค้างได้ไม่เกินกี่ชิ้นต่อหนึ่งรอบ ข้อความที่เปลี่ยนกับภาพที่โหลดช้าทำให้แกว่งได้เล็กน้อย */
const OK = 25,
  ROUNDS = 4;
const c = await connect(),
  ev = (js) => c.evaluate(js);
await c.send("Performance.enable");
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};

/** ชิ้นที่อยู่ในแรมแต่ไม่อยู่บนจอแล้ว · เก็บขยะสองรอบ ของที่ปล่อยเป็นทอดจะได้ไปครบ */
const lost = async () => {
  for (let i = 0; i < 2; i++) {
    await c.send("HeapProfiler.collectGarbage");
    await sleep(60);
  }
  const { metrics } = await c.send("Performance.getMetrics");
  const here = await ev(
    `(() => { let n = 0; const w = document.createTreeWalker(document, NodeFilter.SHOW_ALL); while (w.nextNode()) n++; return n; })()`,
  );
  return metrics.find((m) => m.name === "Nodes").value - here;
};
const nav = (id) => ev(`document.querySelector('button.nav[data-nav="${id}"]')?.click()`);
const esc = () =>
  ev(
    `for (const type of ["keydown", "keyup"]) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: "Escape", code: "Escape", bubbles: true, cancelable: true }))`,
  );

/** กางของในหน้าได้กี่ครั้ง ศูนย์แปลว่าตัวตรวจหาปุ่มไม่เจอ ผลที่ว่าไม่รั่วเชื่อไม่ได้ */
const opened = { กาง: 0, คลิกขวา: 0, หน้าต่าง: 0, แผง: 0, มุมมอง: 0 };
/** ของที่กางได้ในหน้านี้ รายการเลือก เมนู กล่องคำอธิบาย กดเปิดแล้วปิด อย่างละไม่เกิน 3 ชิ้น */
const POPS = ["button.dd", '[aria-haspopup="menu"]', '[aria-haspopup="listbox"]', "button[data-info]"];
const pops = async (root) => {
  for (const sel of POPS)
    for (let k = 0; k < 3; k++) {
      const hit = await ev(
        `(() => { const e = [...document.querySelectorAll(${JSON.stringify(`${root} :is(${sel})`)})].filter((x) => x.checkVisibility() && !x.disabled && x.getAttribute("aria-disabled") !== "true")[${k}]; if (!e) return false; e.click(); return true; })()`,
      );
      if (!hit) break;
      await sleep(70);
      if (await ev(`!!document.querySelector(".infotip, [role=listbox], [role=menu]")`)) opened.กาง++;
      await esc();
      await sleep(50);
    }
};
/** คลิกขวาที่ปกแรก แล้วปิด */
const ctx = async (page) => {
  const hit = await ev(
    `(() => { const e = [...document.querySelectorAll('[data-pageslot="${page}"] .book')].find((x) => x.checkVisibility()); if (!e) return false; const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 30, button: 2 })); return true; })()`,
  );
  if (!hit) return;
  await sleep(90);
  if (await ev(`!!document.querySelector("[role=menu]")`)) opened.คลิกขวา++;
  await esc();
  await sleep(60);
};
/** หน้าต่างซ้อนที่เปิดได้โดยไม่ลงมือทำอะไร [หน้า ปุ่มเปิด] · ปิดด้วย Esc */
const DIALOGS = [["adult", "[data-jav-open-batch]"]];

const pages = await ev(
  `[...document.querySelectorAll("button.nav[data-nav]")].map((b) => b.dataset.nav).filter(Boolean)`,
);
await nav("settings");
await sleep(400);
const secs = await ev(`[...document.querySelectorAll("[data-setnav]")].map((b) => b.dataset.setnav)`);

/** ทุกที่ที่ต้องไปดู ชื่อกับวิธีเข้าไปแล้วออก */
const places = [
  ...pages.map((id) => ({
    name: `หน้า ${id}`,
    go: async () => {
      await nav(id);
      await sleep(180);
      await pops(`[data-pageslot="${id}"]`);
      await ctx(id);
    },
  })),
  ...secs.map((id) => ({
    name: `ตั้งค่า ${id}`,
    go: async () => {
      await nav("settings");
      await ev(`document.querySelector('[data-setnav="${id}"]')?.click()`);
      await sleep(150);
      await pops('[data-pageslot="settings"]');
    },
  })),
  {
    // กดปกสามใบแรก แผงรายละเอียดขึ้นแล้วปิด
    name: "แผงรายละเอียด",
    go: async () => {
      await nav("adult");
      await sleep(150);
      for (let k = 0; k < 3; k++) {
        await ev(
          `[...document.querySelectorAll('[data-pageslot="adult"] .book[data-movie]')].filter((x) => x.checkVisibility())[${k}]?.click()`,
        );
        await sleep(200);
        if (await ev(`!!document.querySelector("[data-detail]")`)) opened.แผง++;
        await ev(`document.querySelector('[data-detail] [aria-label="ปิดแผงรายละเอียด"]')?.click()`);
        await sleep(120);
      }
    },
  },
  {
    // ตาราง สันกล่องสามมิติ แล้วกลับภาพปก · ค่ามุมมองของพี่กัน cdp-client คืนให้ตอนจบ
    name: "มุมมองคลังหนังผู้ใหญ่",
    go: async () => {
      await nav("adult");
      for (const v of ["ตาราง", "สันกล่อง", "ภาพปก"]) {
        const hit = await ev(
          `(() => { const b = [...document.querySelectorAll('[data-pageslot="adult"] .seg button')].find((x) => x.checkVisibility() && x.textContent.trim() === "${v}"); b?.click(); return !!b; })()`,
        );
        if (hit) opened.มุมมอง++;
        await sleep(v === "สันกล่อง" ? 1200 : 350);
      }
    },
  },
  ...DIALOGS.map(([page, sel]) => ({
    name: `หน้าต่าง ${sel}`,
    go: async () => {
      await nav(page);
      await sleep(150);
      await ev(`document.querySelector(${JSON.stringify(sel)})?.click()`);
      await sleep(600);
      if (await ev(`!!document.querySelector("[role=dialog]")`)) opened.หน้าต่าง++;
      for (let i = 0; i < 3 && (await ev(`!!document.querySelector("[role=dialog]")`)); i++) {
        await esc();
        await sleep(200);
      }
    },
  })),
].filter((p) => !only || p.name.includes(only));

const home = async () => {
  await nav("shelf");
  await sleep(200);
};
/** ไปครบทุกที่ในรายการ n รอบ คืนว่าค้างเพิ่มรอบละกี่ชิ้น · รอบแรกอุ่นเครื่อง หน้าโหลดครั้งแรกมีของที่เก็บไว้ถูกต้อง */
const grow = async (list, n) => {
  for (const p of list) await p.go();
  await home();
  const a = await lost();
  for (let i = 0; i < n; i++) for (const p of list) await p.go();
  await home();
  return Math.round(((await lost()) - a) / n);
};

check("อ่านรายชื่อหน้ากับหัวข้อตั้งค่าจากเมนูจริง", pages.length >= 26 && secs.length >= 29, {
  หน้า: pages.length,
  ตั้งค่า: secs.length,
});
const total = args.includes("--each") || only ? null : await grow(places, 1);
if (total !== null) check(`วนครบ ${places.length} ที่ ไม่มีชิ้นส่วนเก่าค้าง`, total <= OK * 4, total);
if (total === null || total > OK * 4) {
  const leaks = [];
  for (const p of places) {
    const n = await grow([p], ROUNDS);
    if (n > OK) leaks.push([p, n]);
    if (n > OK || args.includes("--each") || only) check(p.name, n <= OK, n);
  }
  if (args.includes("--who"))
    for (const [p, n] of leaks) {
      console.log(`\n${p.name} ค้างรอบละ ${n} ชิ้น ใครถืออยู่`);
      for (const line of await holders(c)) console.log("   " + line);
    }
}
if (!only) check("กางรายการ คลิกขวา และเปิดหน้าต่างได้จริงระหว่างวัด", Object.values(opened).every(Boolean), opened);
console.log(`\nผ่าน ${all - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
