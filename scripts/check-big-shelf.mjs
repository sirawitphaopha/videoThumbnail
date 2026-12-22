// ตัวตรวจชั้นคลังใหญ่ วาดเฉพาะแถวใกล้จอ (BUGS ข้อ 715.6) ในระบบจำลอง 900 เรื่อง ไม่ต้องเปิดโปรแกรม
//   การ์ดบนจอไม่กี่สิบใบ แต่แถวครบ · เลื่อนกระโดดแล้วไม่เห็นแถวว่างสักเฟรม · เรื่องที่เลือกอยู่ที่เดิมตอนแผงขวาเปิดปิด · กรอง ค้นหา เปลี่ยนขนาด สลับตาราง แถวที่เห็นมีของครบ
// node scripts/check-big-shelf.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
import { scrolling } from "./check-big-shelf/part-1.mjs";
import { switching } from "./check-big-shelf/part-2.mjs";
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html",
  up = async () => {
    try {
      return (await fetch(URL)).ok;
    } catch {
      return false;
    }
  };
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright"),
  b = await chromium.launch();
let pass = 0,
  fail = 0;
const check = (name, ok, got = "") => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`,
  );
};

async function open(many, page, size = [1600, 1000]) {
  const p = await b.newPage({ viewport: { width: size[0], height: size[1] } });
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error" && /flushSync|same key|validateDOM/.test(m.text())) p.errs.push(m.text().slice(0, 160));
  });
  await p.addInitScript((many) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver = {};
    window.__fxOverBase = new Proxy(
      {},
      {
        get: (_, c) => (x) => {
          const o = window.__fxOver;
          window.__fxOver = undefined;
          const r = window.__TAURI_INTERNALS__.invoke(c, x);
          window.__fxOver = o;
          return r;
        },
      },
    );
    // ป้ายใต้ปกหลายแบบ ความสูงแถวไม่เท่ากันเหมือนคลังจริง
    window.__fxOver.get_library = new AF(
      "a",
      `const r = structuredClone(await window.__fxOverBase.get_library(a)); const b = r.movies.filter((m) => !m.missing && !m.error); r.movies = Array.from({ length: ${many} }, (_, i) => ({ ...structuredClone(b[i % b.length]), id: 'big' + i, name: 'เรื่องที่ ' + String(i).padStart(4, '0') })); return r;`,
    );
  }, many);
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  await p.evaluate(
    (t) =>
      [...document.querySelectorAll("[data-navlist] button.nav")]
        .find((y) => y.querySelector(".navtxt")?.textContent.trim() === t)
        .click(),
    page,
  );
  await p.waitForTimeout(900);
  await p.evaluate(() => {
    const live = () => [...document.querySelectorAll("[data-pageslot]")].find((s) => s.style.display !== "none");
    window.__wrap = () => live().querySelector(".shelfwrap");
    window.__rows = () => {
      const t = live().querySelector("[data-table] tbody");
      return t ? [...t.children] : [...live().querySelectorAll("[data-shelf] > [data-rowend]")];
    };
    // แถวที่โผล่บนจอแต่ยังไม่มีของ
    window.__blank = () => {
      const w = __wrap().getBoundingClientRect();
      return __rows().filter((r) => {
        const q = r.getBoundingClientRect();
        return q.bottom > w.top + 1 && q.top < w.bottom - 1 && r.hasAttribute("data-far");
      }).length;
    };
    // ดูทุกเฟรมระหว่างทำ act ว่าเคยเห็นแถวว่างกี่แถว
    window.__during = async (act, ms = 700) => {
      let worst = 0,
        go = true;
      const tick = () => {
        const h = new MessageChannel();
        h.port1.onmessage = () => {
          worst = Math.max(worst, __blank());
        };
        h.port2.postMessage(0);
        if (go) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      await act();
      await new Promise((r) => setTimeout(r, ms));
      go = false;
      return worst;
    };
  });
  return p;
}

for (const page of ["ชั้นวางหนัง"]) {
  const p = await open(900, page);
  await scrolling(p, check);
  await switching(p, check);
  check("ไม่มีข้อผิดพลาดบนหน้า", p.errs.length === 0, p.errs.slice(0, 3));
  await p.close();
}
{
  // หน้าตรวจไฟล์ ตารางเดียวกันทั้งคลัง
  const p = await open(900, "ตรวจไฟล์");
  const r = await p.evaluate(async () => {
    const w = [...document.querySelectorAll(".ckwrap")].find((e) => e.offsetParent),
      rows = () => [...w.querySelectorAll("tbody tr")],
      cols = () => [...w.querySelectorAll("thead th")].map((e) => Math.round(e.getBoundingClientRect().width)).join();
    const blank = () => {
      const q = w.getBoundingClientRect();
      return rows().filter((x) => {
        const y = x.getBoundingClientRect();
        return y.bottom > q.top + 1 && y.top < q.bottom - 1 && x.hasAttribute("data-far");
      }).length;
    };
    const c0 = cols(),
      out = [blank()];
    for (const f of [0.5, 1, 0.1]) {
      w.scrollTop = (w.scrollHeight - w.clientHeight) * f;
      await new Promise((q) =>
        requestAnimationFrame(() => {
          const h = new MessageChannel();
          h.port1.onmessage = () => {
            out.push(blank());
            q();
          };
          h.port2.postMessage(0);
        }),
      );
      await new Promise((q) => setTimeout(q, 200));
    }
    w.scrollTop = w.scrollHeight;
    await new Promise((q) => setTimeout(q, 300));
    return {
      แถว: rows().length,
      วาด: rows().filter((x) => !x.hasAttribute("data-far")).length,
      ว่าง: out,
      คอลัมน์คงเดิม: c0 === cols(),
      ท้ายสุด: rows().at(-1).dataset.ckrow ?? "",
    };
  });
  check(
    "หน้าตรวจไฟล์ 900 เรื่อง วาดไม่เกิน 120 แถว เลื่อนกระโดดไม่เห็นแถวว่าง คอลัมน์ไม่ขยับ",
    r.แถว === 900 && r.วาด <= 120 && r.ว่าง.every((x) => x === 0) && r.คอลัมน์คงเดิม && r.ท้ายสุด.startsWith("เรื่องที่"),
    r,
  );
  check("หน้าตรวจไฟล์ ไม่มีข้อผิดพลาด", p.errs.length === 0, p.errs.slice(0, 2));
  await p.close();
}
{
  // คลังเล็ก ทุกเรื่องที่เห็นต้องมีของ และเลื่อนสุดครบ
  const p = await open(30, "ชั้นวางหนัง", [1280, 800]);
  const r = await p.evaluate(async () => {
    const w = __wrap(),
      seen = new Set();
    for (let y = 0; y <= w.scrollHeight; y += 300) {
      w.scrollTop = y;
      await new Promise((q) => setTimeout(q, 60));
      w.querySelectorAll(".book").forEach((e) => seen.add(e.dataset.mid));
    }
    return [seen.size, __blank()];
  });
  check("คลัง 30 เรื่อง จอ 1280 × 800 เลื่อนแล้วเห็นครบทุกเรื่อง", r[0] === 30 && r[1] === 0, r);
  check("คลังเล็ก ไม่มีข้อผิดพลาด", p.errs.length === 0, p.errs.slice(0, 2));
  await p.close();
}
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
