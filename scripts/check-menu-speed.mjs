// ตัวตรวจของที่ทำให้กดเปลี่ยนเมนูเร็ว (BUGS ข้อ 693.2) ในระบบจำลอง ไม่ต้องเปิดโปรแกรม · ตัวเลขเวลาจริงวัดด้วย scripts/measure-menu.mjs
//   หน้าที่ซ่อนไม่ถูกคิดใหม่ตอนสลับเมนู แต่ได้ค่าตั้งล่าสุด · หัวข้อตั้งค่าวาดเฉพาะที่เปิด ของที่พิมพ์ค้างไม่หาย · กดเลือกหนังคิดใหม่เฉพาะเล่มที่เปลี่ยน
//   คลัง 900 เรื่อง แถวนอกจอไม่ถูกจัดวาง · ตารางบันทึกวาดทีละชุด อ่านเฉพาะบรรทัดใหม่ · เปลี่ยนโทนแล้วหน้าที่ซ่อนได้สีใหม่ตอนเปิด
// node scripts/check-menu-speed.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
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

async function open(many = 0) {
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  await p.addInitScript((many) => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__log = [];
    window.__fxOver = {};
    window.__n = 5000;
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
    const all = {
      actlog_days:
        "return [{ name: '2026-12-19.log', lines: window.__n, bytes: window.__n * 60 }, { name: '2026-12-18.log', lines: 3, bytes: 90 }];",
      actlog_read:
        "if (a.name !== '2026-12-19.log') return [1,2,3].map((i) => ({ time: '2026-12-18 10:00:0' + i, kind: 'งาน', what: 'เก่า', detail: '' })); const r = []; for (let i = window.__n; i > Math.max(a.skip ?? 0, window.__n - 20000); i--) r.push({ time: '2026-12-19 10:00:00', kind: 'กด', what: 'บรรทัด ' + i, detail: 'หน้า ทดสอบ' }); return r;",
    };
    if (many)
      all.get_library = `const r = structuredClone(await window.__fxOverBase.get_library(a)); const b = r.movies.filter((m) => !m.missing && !m.error); r.movies = Array.from({ length: ${many} }, (_, i) => ({ ...structuredClone(b[i % b.length]), id: 'big' + i, name: 'เรื่องที่ ' + String(i).padStart(4, '0') + (i === ${many} - 1 ? ' ชื่อยาวมากจนล้นช่องใต้ปกแน่นอนไม่ว่าจอกว้างเท่าไหร่ก็ตาม ภาคพิเศษฉบับเต็ม' : ''), path: b[i % b.length].path.replace(/[^\\\\]+$/, 'big' + i + '.mkv') })); return r;`;
    for (const [c, code] of Object.entries(all))
      window.__fxOver[c] = new AF(
        "a",
        `window.__log.push([${JSON.stringify(c)}, structuredClone(a ?? null)]); ${code}`,
      );
    // React เก็บค่าที่ได้รับล่าสุดไว้กับชิ้นบนจอ ชิ้นเดิมแปลว่าไม่ได้คิดใหม่
    window.__props = (e) => e && e[Object.keys(e).find((k) => k.startsWith("__reactProps$"))];
  }, many);
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1500);
  p.nav = async (t, ms = 500) => {
    await p.evaluate(
      (x) =>
        [...document.querySelectorAll("[data-navlist] button.nav")]
          .find((y) => y.querySelector(".navtxt")?.textContent.trim() === x)
          ?.click(),
      t,
    );
    await p.waitForTimeout(ms);
  };
  p.sec = async (s, ms = 500) => {
    await p.evaluate((x) => document.querySelector(`[data-setnav="${x}"]`).click(), s);
    await p.waitForTimeout(ms);
  };
  return p;
}

{
  // หน้าที่ซ่อน
  const p = await open(),
    names = await p.evaluate(() =>
      [...document.querySelectorAll("[data-navlist] .navtxt")].map((e) => e.textContent.trim()),
    );
  for (const n of names) await p.nav(n, 350);
  await p.nav("MediaInfo");
  const n = await p.evaluate(() => {
    window.__keep = [...document.querySelectorAll("[data-pageslot]")]
      .filter((s) => s.style.display === "none")
      .map((s) => [s.dataset.pageslot, s.firstElementChild, window.__props(s.firstElementChild)]);
    return window.__keep.length;
  });
  await p.nav("บิตเรต");
  await p.nav("MediaInfo");
  const re = await p.evaluate(() =>
    window.__keep.filter(([id, e, q]) => id !== "bitrate" && window.__props(e) !== q).map(([id]) => id),
  );
  check("สลับสองหน้า หน้าที่ซ่อนอยู่ไม่ถูกคิดใหม่สักหน้า", n >= 14 && re.length === 0, { ซ่อน: n, คิดใหม่: re });
  await p.nav("ชั้นวางหนัง");
  const on = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('[aria-label="ขนาดปก"] button.on')]
          .find((e) => e.offsetParent)
          ?.textContent.trim(),
      ),
    a = await on();
  await p.evaluate(() =>
    [...document.querySelectorAll('[aria-label="ขนาดปก"] button')]
      .filter((e) => e.offsetParent && !e.classList.contains("on"))[0]
      .click(),
  );
  await p.waitForTimeout(700);
  const c = await on();
  await p.nav("ตั้งค่า");
  await p.nav("ชั้นวางหนัง", 60);
  check("เปลี่ยนค่าตั้งแล้วไปหน้าอื่นกลับมา ยังเป็นค่าใหม่", a !== c && (await on()) === c, [a, c]);
  check(
    "โหมดพัฒนา ปิดตัวจดเวลาของ React",
    await p.evaluate(() => performance.measure("x") === undefined && performance.getEntriesByName("x").length === 0),
  );
  check("ไม่มีข้อผิดพลาดบนหน้า", p.errs.length === 0, p.errs.slice(0, 2));
  await p.close();
}
{
  // หน้าตั้งค่า
  const p = await open();
  await p.nav("ตั้งค่า", 250);
  const full = () =>
    p.evaluate(() =>
      [...document.querySelectorAll("[data-setcard]")].filter((e) => e.childElementCount).map((e) => e.dataset.setcard),
    );
  const f0 = await full();
  check("เปิดหน้าตั้งค่า วาดหัวข้อเดียวก่อน", f0.length === 1, f0);
  await p.waitForTimeout(16000);
  const f1 = await full();
  check("เครื่องว่างแล้วเตรียมหัวข้ออื่นไว้ให้เอง", f1.length >= 15, `${f1.length} หัวข้อ`);
  await p.sec("hotkeys");
  const box = p.locator('[data-setcard="hotkeys"] .hk-top input');
  await box.fill("ซับ");
  await p.waitForTimeout(300);
  const rows = await p.locator("[data-hk-row]").count();
  await p.sec("tone");
  await p.sec("hotkeys");
  check(
    "คำค้นที่พิมพ์ในหัวข้อคีย์ลัดยังอยู่หลังสลับหัวข้อ",
    (await box.inputValue()) === "ซับ" && rows === (await p.locator("[data-hk-row]").count()),
    rows,
  );
  const vis = await p.evaluate(() =>
    [...document.querySelectorAll("[data-settings] > *")]
      .filter((e) => e.offsetParent || e.getClientRects().length)
      .map((e) => e.dataset.setcard ?? e.className),
  );
  check("เห็นหัวข้อเดียวที่เปิด", vis.length === 1 && vis[0] === "hotkeys", vis);
  // บันทึกการใช้งาน
  await p.sec("log", 900);
  const R = () => p.locator("[data-log-row]").count(),
    r0 = await R(),
    skips = () =>
      p.evaluate(() =>
        window.__log.filter(([c, a]) => c === "actlog_read" && a.name === "2026-12-19.log").map(([, a]) => a.skip),
      );
  check("ตารางบันทึก 5,000 บรรทัด วาดชุดแรกไม่เกิน 600 แถว", r0 > 50 && r0 <= 600, r0);
  const w = () =>
      p.evaluate(() =>
        [...document.querySelectorAll("[data-log-table] th")]
          .map((e) => Math.round(e.getBoundingClientRect().width))
          .join(),
      ),
    w0 = await w();
  for (let i = 0; i < 14; i++) {
    await p.evaluate(() => {
      const t = document.querySelector("[data-log-table]");
      t.scrollTop = t.scrollHeight;
    });
    await p.waitForTimeout(120);
  }
  check("เลื่อนลงเรื่อย ๆ วาดต่อจนครบเพดาน 3,000 แถว คอลัมน์กว้างเท่าเดิม", (await R()) === 3000 && w0 === (await w()), [
    await R(),
    w0,
    await w(),
  ]);
  await p.sec("tone");
  await p.evaluate(() => {
    window.__n = 5004;
  });
  await p.sec("log", 900);
  const top = await p.evaluate(() =>
      [...document.querySelectorAll("[data-log-row] .logwhat")].slice(0, 5).map((e) => e.textContent),
    ),
    sk = await skips();
  check(
    "เปิดซ้ำอ่านเฉพาะบรรทัดใหม่ ต่อหน้าของเดิมครบ",
    sk.at(-1) === 5000 && top.join() === [5004, 5003, 5002, 5001, 5000].map((i) => "บรรทัด " + i).join(),
    { ข้าม: sk, top },
  );
  await p.click("[data-log-reload]");
  await p.waitForTimeout(900);
  check("กดอ่านใหม่ อ่านทั้งไฟล์", (await skips()).at(-1) === 0, await skips());
  // ฝั่ง Rust ส่งมาไม่เกิน 20,000 แถว ยอดบนแถบต้องเป็นของทั้งวัน กรองแล้วบอกเท่าที่กรองได้ (BUGS ข้อ 712)
  await p.sec("tone");
  await p.evaluate(() => {
    window.__n = 25000;
  });
  await p.sec("log", 900);
  await p.click("[data-log-reload]");
  await p.waitForTimeout(900);
  const note = () => p.evaluate(() => document.querySelector("[data-log-more]")?.textContent ?? ""),
    n1 = await note();
  await p.locator('[data-setcard="log"] [aria-label="ค้นในบันทึก"]').first().fill("บรรทัด 24");
  await p.waitForTimeout(600);
  const n2 = await note();
  check("วันที่ยาวเกิน 20,000 บรรทัด บอกยอดจริงของวัน", n1.includes("25,000") && !n2.includes("25,000"), [n1, n2]);
  check("ไม่มีข้อผิดพลาดบนหน้าตั้งค่า", p.errs.length === 0, p.errs.slice(0, 2));
  await p.close();
}
{
  // เปลี่ยนโทนตอนหน้าอื่นซ่อนอยู่
  // สีของทุกชิ้นที่เขียนสีในแท็ก ในหน้าที่ซ่อน เทียบกับเปิดหน้านั้นหลังเปลี่ยนโทนแล้ว
  const p = await open(),
    P = ["ชั้นวางหนัง", "ตรวจไฟล์", "เสียงและซับ", "ใส่โปสเตอร์"],
    ink = () =>
      p.evaluate(() => {
        const s = [...document.querySelectorAll("[data-pageslot]")].find((x) => x.style.display !== "none");
        return [...s.querySelectorAll("[style], svg[stroke], svg [stroke], svg[fill], svg [fill]")]
          .map((e) => [
            e.getAttribute("stroke"),
            e.getAttribute("fill"),
            (e.getAttribute("style") ?? "").match(/(#[0-9a-f]{6}|rgba?\([^)]*\))/gi),
          ])
          .filter((x) => /#|rgb/.test(JSON.stringify(x)))
          .map((x) => JSON.stringify(x))
          .join("|");
      });
  const teal = async () => {
    await p.nav("ตั้งค่า");
    await p.sec("tone");
    await p.evaluate(() => document.querySelector('[data-tone="teal"]').click());
    await p.waitForTimeout(700);
  };
  const c0 = [],
    c1 = [],
    c2 = [],
    id = true;
  for (const n of P) {
    await p.nav(n, 700);
    c0.push(await ink());
  }
  await teal();
  for (const n of P) {
    await p.nav(n, 30);
    c1.push(await ink());
  }
  await p.reload();
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1500);
  await teal();
  for (const n of P) {
    await p.nav(n, 700);
    c2.push(await ink());
  }
  check("เปลี่ยนโทนแล้วกลับไปหน้าที่ซ่อนอยู่ ได้สีโทนใหม่ตั้งแต่เฟรมแรก", id && c1.join() === c2.join() && c0.join() !== c1.join(), {
    เปลี่ยนจริง: c0.join() !== c1.join(),
    ต่าง: P.filter((_, i) => c1[i] !== c2[i]),
    ชิ้น: c1.map((x) => x.split("|").length),
  });
  await p.close();
}
{
  // คลังใหญ่
  const p = await open(900);
  await p.nav("ชั้นวางหนัง", 900);
  const s = await p.evaluate(() => {
    const r = [...document.querySelectorAll("[data-shelf] > [data-rowend]")].filter((e) => e.offsetParent),
      v = r.filter(
        (e) =>
          !e.hasAttribute("data-far") &&
          e.previousElementSibling?.firstElementChild?.checkVisibility({ contentVisibilityAuto: true }),
      );
    return { แถว: r.length, จัดวาง: v.length, เล่ม: document.querySelectorAll("[data-shelf] .book").length };
  });
  check("คลัง 900 เรื่อง จัดวางเฉพาะแถวใกล้จอ", s.แถว >= 80 && s.เล่ม > 20 && s.เล่ม <= 200 && s.จัดวาง < s.แถว / 3, s);
  // บันทึกค่าตั้งที่การ์ดไม่ได้ใช้ การ์ดต้องไม่คิดใหม่ · ค่าที่ชื่อนักแสดงบนการ์ดใช้ ต้องคิดใหม่ (BUGS ข้อ 715.3)
  const sv = await p.evaluate(async () => {
    const ctx = () => {
      const e = document.querySelector("[data-navlist]");
      for (let f = e[Object.keys(e).find((k) => k.startsWith("__reactFiber$"))]; f; f = f.return) {
        const v = f.memoizedProps?.value;
        if (v?.settings && v?.update) return v;
      }
      return null;
    };
    const B = [...document.querySelectorAll("[data-shelf] .book")].filter((e) => e.offsetParent),
      out = {};
    for (const [name, patch] of [
      ["เตือนไดรฟ์", { driveWarnPct: 12 }],
      ["ตัวสะกด", { javRomajiStyle: "kunrei" }],
      ["คืน", { javRomajiStyle: "hepburn" }],
    ]) {
      const old = B.map((e) => window.__props(e));
      let worst = 0,
        prev = performance.now(),
        on = true;
      const tick = () => {
        const n = performance.now();
        worst = Math.max(worst, n - prev);
        prev = n;
        if (on) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      await ctx().update(patch);
      await new Promise((r) => setTimeout(r, 700));
      on = false;
      out[name] = {
        การ์ดบนจอ: B.length,
        คิดใหม่: B.filter((e, i) => window.__props(e) !== old[i]).length,
        เฟรมช้าสุด: Math.round(worst),
      };
    }
    return out;
  });
  check(
    "คลัง 900 เรื่อง บันทึกค่าที่การ์ดไม่ใช้ ไม่มีการ์ดไหนคิดใหม่ ค่าที่การ์ดใช้คิดใหม่ครบ",
    sv.เตือนไดรฟ์.คิดใหม่ === 0 && sv.ตัวสะกด.คิดใหม่ === sv.ตัวสะกด.การ์ดบนจอ,
    sv,
  );
  await p.evaluate(() => document.querySelector("[data-shelf] .book").click());
  await p.waitForTimeout(1500); // แผงขวาเปิด ชั้นจัดแถวใหม่ครั้งเดียว
  const ms = await p.evaluate(async () => {
    const B = [...document.querySelectorAll("[data-shelf] .book")],
      t = [];
    window.__keep = B.map((e) => window.__props(e));
    for (const i of [2, 5, 9]) {
      const a = performance.now();
      B[i].click();
      await new Promise((r) =>
        requestAnimationFrame(() => {
          const h = new MessageChannel();
          h.port1.onmessage = r;
          h.port2.postMessage(0);
        }),
      );
      t.push(Math.round(performance.now() - a));
      await new Promise((r) => setTimeout(r, 500));
    }
    return { t, คิดใหม่: B.filter((e, i) => window.__props(e) !== window.__keep[i]).length };
  });
  check("กดเลือกสามเรื่อง คิดใหม่เฉพาะเล่มที่กด", ms.คิดใหม่ <= 4, ms);
  await p.evaluate(() => [...document.querySelectorAll("[data-shelf] > [data-rowend]")].at(-1).scrollIntoView());
  await p.waitForTimeout(500);
  const end = await p.evaluate(() => {
    const e = [...document.querySelectorAll("[data-shelf] .book")].at(-1),
      r = e.getBoundingClientRect();
    return [
      e.dataset.movie,
      r.top > 0 && r.bottom <= innerHeight + 40,
      e.checkVisibility({ contentVisibilityAuto: true }),
    ];
  });
  check("เลื่อนไปท้ายชั้น เรื่องสุดท้ายขึ้นครบ", end[1] && end[2], end);
  const ov = () => p.evaluate(() => [...document.querySelectorAll("[data-shelf] .bn1")].at(-1).dataset.ov ?? ""),
    o1 = await ov();
  await p.evaluate(() => {
    const e = [...document.querySelectorAll("[data-shelf] .bn1")].at(-1);
    delete e.dataset.ov;
  });
  await p.nav("บิตเรต");
  await p.nav("ชั้นวางหนัง");
  check("ชื่อยาวของเรื่องที่อยู่นอกจอ ได้ป้ายจางท้ายเมื่อเลื่อนถึง และเมื่อกลับมาที่หน้า", o1 === "m" && (await ov()) === "m", [
    o1,
    await ov(),
  ]);
  await p.close();
}
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
