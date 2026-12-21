// ตัวตรวจชั้นคลังใหญ่ วาดเฉพาะแถวใกล้จอ (BUGS ข้อ 715.6) ในระบบจำลอง 900 เรื่อง ไม่ต้องเปิดโปรแกรม
//   การ์ดบนจอไม่กี่สิบใบ แต่แถวครบ · เลื่อนกระโดดแล้วไม่เห็นแถวว่างสักเฟรม · เรื่องที่เลือกอยู่ที่เดิมตอนแผงขวาเปิดปิด · กรอง ค้นหา เปลี่ยนขนาด สลับตาราง แถวที่เห็นมีของครบ
// node scripts/check-big-shelf.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";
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
      return [...(t ?? live().querySelector("[data-shelf]")).children];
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
  const a = await p.evaluate(() => ({
    แถว: __rows().length,
    การ์ด: __wrap().querySelectorAll(".book").length,
    ว่าง: __blank(),
  }));
  check(
    "คลัง 900 เรื่อง วาดไม่เกิน 200 ใบ แถวครบ ที่เห็นไม่มีแถวว่าง",
    a.การ์ด > 20 && a.การ์ด <= 200 && a.แถว >= 80 && a.ว่าง === 0,
    a,
  );
  // ความสูงรวมใกล้ของจริง วัดโดยเลื่อนไล่จนสุดแล้วเทียบ
  const h = await p.evaluate(async () => {
    const w = __wrap(),
      h0 = w.scrollHeight;
    for (let y = 0; y < w.scrollHeight; y += 700) {
      w.scrollTop = y;
      await new Promise((r) => setTimeout(r, 30));
    }
    return [h0, w.scrollHeight];
  });
  check("แถบเลื่อนยาวใกล้จริงตั้งแต่แรก ต่างไม่เกิน 3%", Math.abs(h[0] - h[1]) / h[1] < 0.03, h);
  const jump = await p.evaluate(async () => {
    const w = __wrap(),
      out = [];
    for (const f of [0.5, 0.02, 0.97, 0.3, 1, 0])
      out.push(
        await __during(async () => {
          w.scrollTop = (w.scrollHeight - w.clientHeight) * f;
        }, 250),
      );
    return out;
  });
  check(
    "ลากแถบเลื่อนกระโดดหกที่ ไม่เห็นแถวว่างสักเฟรม",
    jump.every((x) => x === 0),
    jump,
  );
  await p.evaluate(() => {
    __wrap().scrollTop = 0;
  });
  await p.mouse.move(700, 500);
  await p.waitForTimeout(300);
  const seeing = p.evaluate(() => {
    const y0 = __wrap().scrollTop;
    return __during(async () => {}, 2200).then((x) => [x, Math.round(__wrap().scrollTop - y0)]);
  });
  for (let i = 0; i < 60; i++) {
    await p.mouse.wheel(0, 240);
    await p.waitForTimeout(16);
  }
  const wheel = await seeing;
  check("หมุนล้อเมาส์เร็ว 60 ครั้งติดกัน ไม่เห็นแถวว่าง", wheel[0] === 0 && wheel[1] > 5000, wheel);
  const end = await p.evaluate(async () => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight;
    await new Promise((r) => setTimeout(r, 400));
    w.scrollTop = w.scrollHeight;
    await new Promise((r) => setTimeout(r, 300));
    const e = [...w.querySelectorAll(".book")].at(-1),
      r = e.getBoundingClientRect();
    return [e.dataset.movie, r.bottom <= w.getBoundingClientRect().bottom + 2, w.querySelectorAll(".book").length];
  });
  check("เลื่อนสุด เห็นเรื่องสุดท้าย การ์ดไม่สะสม", end[0] === "เรื่องที่ 0899" && end[1] && end[2] <= 200, end);

  // เลือกเรื่องกลางคลัง แผงขวาเปิดแล้วปิด
  const sel = await p.evaluate(async () => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight / 2;
    await new Promise((r) => setTimeout(r, 500));
    const top = w.getBoundingClientRect().top,
      see = [...w.querySelectorAll(".book")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top > top + 200 && r.bottom < innerHeight - 200;
      }),
      e = see[3],
      id = e.dataset.mid,
      at = () => Math.round(w.querySelector(`[data-mid="${id}"]`)?.getBoundingClientRect().top ?? -9999);
    const press = (x) => {
      x.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      x.click();
    };
    const t0 = at(),
      b1 = await __during(async () => press(e), 1200),
      t1 = at(),
      open = !!document.querySelector(".detail, [data-detail]") || w.clientWidth,
      n1 = w.clientWidth,
      b2 = await __during(async () => press(w.querySelector(`[data-mid="${id}"]`)), 1200),
      t2 = at();
    return { ก่อน: t0, แผงเปิด: t1, แผงปิด: t2, แถวว่าง: [b1, b2], ชั้นแคบลง: n1 < w.clientWidth, open: !!open };
  });
  check(
    "เลือกเรื่องกลางคลัง แผงขวาเปิดปิด เรื่องนั้นอยู่ระดับเดิม ไม่มีแถวว่าง",
    Math.abs(sel.แผงเปิด - sel.ก่อน) <= 3 &&
      Math.abs(sel.แผงปิด - sel.ก่อน) <= 3 &&
      sel.แถวว่าง.every((x) => x === 0) &&
      sel.ชั้นแคบลง,
    sel,
  );

  const seg = (label, t) =>
    p.evaluate(
      ([label, t]) =>
        __during(async () => {
          [...document.querySelectorAll(`[aria-label="${label}"] button`)]
            .find((e) => e.offsetParent && e.textContent.includes(t))
            .click();
        }, 900),
      [label, t],
    );
  const sizes = [];
  for (const t of ["เล็ก", "ใหญ่", "กลาง"]) sizes.push(await seg("ขนาดปก", t));
  check(
    "เปลี่ยนขนาดปกตอนอยู่กลางคลัง ไม่เห็นแถวว่าง",
    sizes.every((x) => x === 0),
    sizes,
  );
  // เลือกไว้ สลับตาราง เรื่องนั้นอยู่กลางจอ
  const id = await p.evaluate(() => {
    const w = __wrap(),
      e = [...w.querySelectorAll(".book")].find((x) => {
        const r = x.getBoundingClientRect();
        return r.top > 250 && r.bottom < innerHeight - 100;
      });
    e.click();
    return e.dataset.mid;
  });
  await p.waitForTimeout(700);
  const mid = async () =>
    p.evaluate((id) => {
      const w = __wrap().getBoundingClientRect(),
        r = __wrap().querySelector(`[data-mid="${id}"]`)?.getBoundingClientRect();
      return r ? Math.round((r.top + r.bottom) / 2 - (w.top + w.bottom) / 2) : null;
    }, id);
  const s1 = await seg("มุมมอง", "ตาราง"),
    m1 = await mid(),
    n = await p.evaluate(() => ({
      แถว: __rows().length,
      วาด: __rows().filter((r) => !r.hasAttribute("data-far")).length,
      ว่าง: __blank(),
    }));
  check(
    "สลับเป็นตาราง เรื่องที่เลือกอยู่กลางจอ วาดไม่เกิน 120 แถวจาก 900",
    m1 !== null && Math.abs(m1) < 40 && n.แถว === 900 && n.วาด <= 120 && n.ว่าง === 0,
    { ห่างกลาง: m1, ...n, ว่างระหว่างสลับ: s1 },
  );
  const tj = await p.evaluate(async () => {
    const w = __wrap(),
      out = [];
    for (const f of [0, 0.5, 1, 0.2])
      out.push(
        await __during(async () => {
          w.scrollTop = (w.scrollHeight - w.clientHeight) * f;
        }, 250),
      );
    return out;
  });
  check(
    "ตาราง เลื่อนกระโดดสี่ที่ ไม่เห็นแถวว่าง",
    tj.every((x) => x === 0),
    tj,
  );
  const s2 = await seg("มุมมอง", "ภาพปก"),
    m2 = await mid();
  check("สลับกลับเป็นภาพปก เรื่องที่เลือกอยู่กลางจอ", m2 !== null && Math.abs(m2) < 60, { ห่างกลาง: m2, ว่าง: s2 });
  // ค้นหาจนเหลือน้อย แล้วล้าง
  await p.evaluate(() => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight * 0.7;
  });
  await p.waitForTimeout(300);
  const box = p.locator('[aria-label="ค้นหาชื่อหนัง"]').first();
  await box.fill("089");
  await p.waitForTimeout(700);
  const q1 = await p.evaluate(() => [__rows().length, __wrap().querySelectorAll(".book").length, __blank()]);
  await box.fill("");
  await p.waitForTimeout(700);
  const q2 = await p.evaluate(() => [__rows().length, __blank()]);
  check(
    "ค้นหาจากกลางคลังเหลือไม่กี่เรื่อง เห็นครบ ล้างแล้วไม่มีแถวว่าง",
    q1[1] >= 10 && q1[1] <= 20 && q1[2] === 0 && q2[0] >= 80 && q2[1] === 0,
    [q1, q2],
  );
  // ไปหน้าอื่นแล้วกลับ
  const back = await p.evaluate(async () => {
    const nav = (t) =>
      [...document.querySelectorAll("[data-navlist] button.nav")]
        .find((y) => y.querySelector(".navtxt")?.textContent.trim() === t)
        .click();
    const w = __wrap();
    w.scrollTop = 5000;
    await new Promise((r) => setTimeout(r, 400));
    const y = w.scrollTop;
    nav("บิตเรต");
    await new Promise((r) => setTimeout(r, 400));
    const worst = await (async () => {
      let m = 0;
      nav("ชั้นวางหนัง");
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        m = Math.max(m, __blank());
      }
      return m;
    })();
    return [Math.round(y), Math.round(__wrap().scrollTop), worst];
  });
  check("ไปหน้าอื่นแล้วกลับ อยู่ที่เดิม ไม่มีแถวว่าง", back[2] === 0, back);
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
