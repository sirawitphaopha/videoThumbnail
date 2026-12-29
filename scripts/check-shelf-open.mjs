// ชั้นหนังผู้ใหญ่คลังใหญ่ เข้าเมนูเบา และปกค่อย ๆ ลอยขึ้นตอนเลื่อน (BUGS ข้อ 1012.1 1012.2) · หน้าจำลอง หนังสร้างเอง 925 เรื่อง
// node scripts/check-shelf-open.mjs [โฟลเดอร์ภาพ]
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html",
  shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const up = async () => {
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
    { stdio: "ignore", windowsHide: true },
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
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${JSON.stringify(got)}`}`);
};

async function open(motion) {
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, reducedMotion: motion });
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  await p.addInitScript(() => {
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
    window.__fxOver.get_library = new AF(
      "a",
      `const r = structuredClone(await window.__fxOverBase.get_library(a)); const b = r.movies.filter((m) => !m.missing && !m.error); r.movies = Array.from({ length: 925 }, (_, i) => ({ ...structuredClone(b[i % b.length]), id: 'big' + i, name: 'TST-' + String(i).padStart(3, '0'), path: 'X:\\\\A\\\\TST-' + i + '.mkv', coverAspect: 0.7 })); return r;`,
    );
    window.__fxOver.get_settings = new AF(
      "a",
      `const r = structuredClone(await window.__fxOverBase.get_settings(a)); r.settings.adultFolders = ['X:\\\\A']; return r;`,
    );
    window.__fxOver.jav_meta_list = new AF(
      "a",
      `return Array.from({ length: 925 }, (_, i) => ({ movieId: 'big' + i, code: 'TST-' + String(i).padStart(3, '0'), titleOrig: '題名' + i, titleEn: '', releaseDate: '2021-12-07', studio: 'Studio ' + (i % 60), label: 'Label ' + (i % 90), series: 'Series ' + (i % 200) + (i % 200 === 7 ? ' ชื่อยาวที่สุดในรายการนี้แน่นอน ยาวจนปุ่มกับรายการไม่พอ ต้องเลื่อนถึงจะอ่านจบทั้งชื่อ' : ''), director: '', actresses: [{ name: 'Name ' + (i % 430), romaji: 'Name ' + (i % 430), kanji: '名' + (i % 430), aliases: [] }], tags: ['T' + (i % 40)], coverUrl: '', source: 'FANZA', updatedAt: '', runtime: '', rating: '', plot: '', covers: [], asked: [] }));`,
    );
  });
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    window.__go = async (l) => {
      document.querySelector(`button.nav[aria-label="${l}"]`).click();
      await new Promise((r) => setTimeout(r, 700));
    };
    window.__wrap = () =>
      [...document.querySelectorAll('[data-pageslot="adult"] .shelfwrap')].find((w) => w.clientHeight);
    // การ์ดที่ขึ้นจอเกินครึ่งใบ กับความทึบตอนนี้
    window.__seen = () => {
      const w = __wrap().getBoundingClientRect();
      return [...__wrap().querySelectorAll(".book[data-mid]")]
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.top + r.height / 2 < w.bottom && r.bottom > w.top)
        .map(({ e }) => ({ id: e.dataset.mid, o: +getComputedStyle(e).opacity, run: e.getAnimations().length }));
    };
    window.__frames = (n) =>
      new Promise((r) => {
        const f = () => (n-- ? requestAnimationFrame(f) : r());
        f();
      });
  });
  return p;
}

const p = await open("no-preference");
const first = await p.evaluate(async () => {
  await __go("คลังหนังผู้ใหญ่");
  return __seen();
});
check(
  "เปิดหน้าครั้งแรก ปกที่เห็นขึ้นทันที ไม่มีใบไหนจางหรือเล่น",
  first.length > 5 && first.every((x) => x.o === 1 && !x.run),
  first.length,
);
if (shots) await p.screenshot({ path: join(shots, "1-เปิดหน้า.png") });

// ① เข้าเมนูเบา
const hid = await p.evaluate(() => {
  const l = [...document.querySelectorAll("[data-jav-bar] button.dd")];
  return { ปุ่ม: l.length, ชิ้นในปุ่มมากสุด: Math.max(...l.map((x) => x.querySelectorAll("span").length)) };
});
check("ปุ่มตัวกรองไม่วาดชื่อทุกชื่อซ่อนไว้ข้างใน", hid.ปุ่ม >= 5 && hid.ชิ้นในปุ่มมากสุด <= 8, hid);
const LONG = "Series 7 ชื่อยาวที่สุดในรายการนี้แน่นอน ยาวจนปุ่มกับรายการไม่พอ ต้องเลื่อนถึงจะอ่านจบทั้งชื่อ";
const wide = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-bar] button.dd")].map((d) => [
    (d.ariaLabel ?? "").split(":")[0],
    d.offsetWidth,
  ]),
);
check("ปุ่มที่เป็นรายชื่อสามปุ่มกว้าง 200 เท่ากัน ไม่ยืดตามชื่อยาว", wide.filter(([, w]) => w === 200).length === 3, wide);
{
  await p.locator("[data-jav-bar] [data-jav-more]").click();
  const btn = p.locator('[data-jav-bar] button.dd[aria-label^="กรองซีรีส์"]');
  await btn.click();
  await p.keyboard.type("ชื่อยาวที่สุด");
  await p.waitForTimeout(400);
  const row = p.locator('.menu[role="listbox"] .opt').first();
  const at = () =>
    row.evaluate((e) => {
      const t = e.querySelector(".opt-t"),
        m = e.closest(".menu").getBoundingClientRect();
      return {
        เลื่อนไป: Math.round(-parseFloat(getComputedStyle(t).textIndent)),
        ต้องเลื่อน: parseFloat(t.style.getPropertyValue("--ov")) || 0,
        กล่องกว้าง: Math.round(m.width),
        // รายการกว้างเท่าช่องที่กด (BUGS ข้อ 1402.1)
        ปุ่มกว้าง: document.querySelector(`[data-jav-bar] button.dd[aria-label^="กรองซีรีส์"]`).offsetWidth,
        ชื่อ: t.textContent,
      };
    });
  await p.mouse.move(5, 500);
  await p.waitForTimeout(600);
  await row.hover();
  await p.waitForTimeout(900);
  const mid = await at();
  if (shots) await p.screenshot({ path: join(shots, "4-ชื่อยาวในรายการกำลังเลื่อน.png") });
  await p.waitForTimeout(9000);
  const end = await at();
  check(
    "ชื่อยาวในรายการ ชี้แล้วเลื่อนเองจนสุดชื่อ",
    mid.เลื่อนไป > 0 &&
      mid.เลื่อนไป < mid.ต้องเลื่อน &&
      Math.abs(end.เลื่อนไป - end.ต้องเลื่อน) <= 1 &&
      end.ชื่อ === LONG &&
      mid.กล่องกว้าง === mid.ปุ่มกว้าง &&
      end.กล่องกว้าง === end.ปุ่มกว้าง,
    { mid, end },
  );
  await row.click();
  await p.mouse.move(5, 500);
  await p.waitForTimeout(500);
  const t = () =>
    btn.evaluate((e) => ({
      กว้าง: e.offsetWidth,
      เลื่อนไป: Math.round(-parseFloat(getComputedStyle(e.querySelector(".dd-t")).textIndent)),
      จาง: e.querySelector(".dd-t").dataset.ov,
    }));
  const rest = await t();
  await btn.hover();
  await p.waitForTimeout(1500);
  const run = await t();
  if (shots) await p.screenshot({ path: join(shots, "5-ปุ่มที่เลือกชื่อยาว.png") });
  check(
    "เลือกชื่อยาวแล้วปุ่มไม่ยืด ท้ายชื่อจาง ชี้ปุ่มแล้วเลื่อน",
    rest.กว้าง === 200 && rest.จาง === "m" && rest.เลื่อนไป === 0 && run.กว้าง === 200 && run.เลื่อนไป > 20,
    { rest, run },
  );
  await p.locator("[data-jav-clear-filter]").click();
  await p.waitForTimeout(300);
}
const again = await p.evaluate(async () => {
  await __go("ชั้นวางหนัง");
  let n = 0;
  const old = Array.prototype.sort,
    names = (l) => l.length > 100 && typeof l[0] === "string";
  Array.prototype.sort = function (...a) {
    if (names(this)) n++;
    return old.apply(this, a);
  };
  await __go("คลังหนังผู้ใหญ่");
  Array.prototype.sort = old;
  return n;
});
check("กลับเข้าเมนู ไม่นับและเรียงรายชื่อตัวกรองใหม่", again === 0, again);
const cnt = await p.evaluate(async () => {
  const d = [...document.querySelectorAll("[data-jav-bar] button.dd")].find((x) =>
    x.ariaLabel.startsWith("กรองนักแสดง"),
  );
  d.click();
  await __frames(3);
  const o = [...document.querySelectorAll('.menu[role="listbox"] .opt')];
  const r = { หัว: o[0]?.textContent, แถว: o.length };
  [...document.querySelectorAll('[data-ddsort="count"]')]
    .at(-1)
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await __frames(3);
  r.เลขแรกหลังเรียงตามจำนวน = document.querySelectorAll('.menu[role="listbox"] .opt .note')[0]?.textContent;
  [...document.querySelectorAll('[data-ddsort="name"]')]
    .at(-1)
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  d.click();
  return r;
});
check("กางตัวกรองนักแสดงแล้วครบ 430 ชื่อ เรียงตามจำนวนได้", cnt.แถว === 431 && cnt.เลขแรกหลังเรียงตามจำนวน === "3", cnt);

// ② ปกลอยขึ้นตอนเลื่อน
const wait = await p.evaluate(() => [...__wrap().querySelectorAll(".book[data-wait]")].length);
check("การ์ดใต้จอซ่อนรออยู่", wait > 5, wait);
const down = await p.evaluate(async () => {
  const had = new Set(__seen().map((x) => x.id)),
    w = __wrap(),
    log = [];
  w.scrollTop += Math.round(w.clientHeight * 0.5);
  for (let i = 0; i < 60; i++) {
    await __frames(1);
    log.push(
      __seen()
        .filter((x) => !had.has(x.id))
        .map((x) => x.o),
    );
  }
  return {
    ใบใหม่: log[0].length,
    เฟรมแรกทึบสุด: Math.max(...log[0]),
    เห็นตอนจาง: log.some((l) => l.some((o) => o > 0.1 && o < 0.9)),
    จบ: Math.min(...__seen().map((x) => x.o)),
  };
});
check(
  "เลื่อนลง ใบใหม่เริ่มจากจางแล้วค่อยชัด ไม่แวบเต็มใบก่อน",
  down.ใบใหม่ > 3 && down.เฟรมแรกทึบสุด < 0.5 && down.เห็นตอนจาง && down.จบ === 1,
  down,
);
const wave = await p.evaluate(async () => {
  const w = __wrap();
  w.scrollTop += Math.round(w.clientHeight * 0.4);
  await __frames(9);
  const l = [...w.querySelectorAll("[data-shelf] > .book")],
    head = l.find((e) => e.getAnimations().length);
  return l.filter((e) => head && e.offsetTop === head.offsetTop).map((e) => +(+getComputedStyle(e).opacity).toFixed(2));
});
check(
  "ในแถวเดียวกันไล่จากซ้ายไปขวา",
  wave.length > 3 && wave[0] > wave.at(-1) && wave.every((o, i) => !i || o <= wave[i - 1]),
  wave,
);
if (shots) await p.screenshot({ path: join(shots, "2-ระหว่างลอยขึ้น.png") });
await p.waitForTimeout(900);
if (shots) await p.screenshot({ path: join(shots, "3-ลอยขึ้นครบ.png") });
const back = await p.evaluate(async () => {
  const w = __wrap(),
    at = w.scrollTop;
  let ran = 0;
  const look = () => (ran = Math.max(ran, __seen().filter((x) => x.run || x.o < 1).length));
  w.scrollTop = 0;
  for (let i = 0; i < 10; i++) {
    await __frames(1);
    look();
  }
  w.scrollTop = at;
  for (let i = 0; i < 10; i++) {
    await __frames(1);
    look();
  }
  return ran;
});
check("เลื่อนกลับขึ้นแล้วลงที่เดิม ไม่เล่นซ้ำ", back === 0, back);
const menu = await p.evaluate(async () => {
  document.querySelector('button.nav[aria-label="ชั้นวางหนัง"]').click();
  await __frames(20);
  document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click();
  let ran = 0;
  for (let i = 0; i < 15; i++) {
    await __frames(1);
    ran = Math.max(ran, __seen().filter((x) => x.run || x.o < 1).length);
  }
  return ran;
});
check("สลับเมนูไปกลับ ไม่เล่นซ้ำ", menu === 0, menu);
const jump = await p.evaluate(async () => {
  const w = __wrap();
  w.scrollTop = w.scrollHeight;
  await __frames(3);
  const a = __seen().length;
  await new Promise((r) => setTimeout(r, 900));
  w.scrollTop = w.scrollHeight;
  await new Promise((r) => setTimeout(r, 900));
  const l = __seen();
  return { ตอนถึง: a, ใบ: l.length, จางค้าง: l.filter((x) => x.o < 1).length, ใบสุดท้าย: l.some((x) => x.id === "big924") };
});
check("ลากแถบเลื่อนไปล่างสุดทีเดียว ขึ้นครบไม่มีใบค้าง", jump.ใบ > 3 && !jump.จางค้าง && jump.ใบสุดท้าย, jump);
const sort = await p.evaluate(async () => {
  const d = [...document.querySelectorAll("[data-jav-bar] button.dd")].find((x) => x.ariaLabel.startsWith("กรองสตูดิโอ"));
  d.click();
  await __frames(3);
  [...document.querySelectorAll('.menu[role="listbox"] .opt')]
    .find((x) => x.textContent.startsWith("Studio 41"))
    .click();
  await new Promise((r) => setTimeout(r, 250));
  const l = __seen();
  return { ใบ: l.length, ไม่ชัด: l.filter((x) => x.o < 1).length };
});
check("กรองแล้วผลขึ้นทันที ไม่มีใบค้างซ่อน", sort.ใบ > 3 && !sort.ไม่ชัด, sort);
// ③ แผงรายละเอียดทับบนคลัง (BUGS ข้อ 1023) · จำนวนต่อแถวเปลี่ยนเพราะหน้าต่างแคบลง ใบเดิมต้องอยู่ต่อ (BUGS ข้อ 1012.3)
await p.evaluate(async () => {
  document.querySelector("[data-jav-clear-filter]").click();
  await new Promise((r) => setTimeout(r, 300));
  __wrap().scrollTop = 3000;
  await new Promise((r) => setTimeout(r, 900));
  window.__cards = () => [...__wrap().querySelectorAll(".book[data-mid]")];
  window.__shape = () => {
    const l = __cards();
    return { ต่อแถว: l.filter((e) => e.offsetTop === l[0].offsetTop).length, กว้าง: __wrap().clientWidth };
  };
  window.__keep = () => (window.__old = new Map(__cards().map((e) => [e.dataset.mid, e])));
  window.__lost = () => {
    const now = __cards().filter((e) => __old.has(e.dataset.mid));
    return { อยู่ต่อ: now.length, สร้างทับใบเดิม: now.filter((e) => __old.get(e.dataset.mid) !== e).length };
  };
  __keep();
});
const over = await p.evaluate(async () => {
  const was = __shape();
  __cards()
    .filter((e) => e.getBoundingClientRect().top > __wrap().getBoundingClientRect().top + 20)[2]
    .click();
  await new Promise((r) => setTimeout(r, 500));
  const d = document.querySelector('[data-pageslot="adult"] [data-detail]').getBoundingClientRect(),
    w = __wrap().getBoundingClientRect();
  // จิ้มทั่วแผง ต้องโดนแผง ไม่โดนการ์ดหรือหัวตารางที่อยู่ข้างใต้
  let under = 0;
  for (let y = d.top + 6; y < d.bottom - 6; y += 40)
    for (let x = d.left + 6; x < d.right - 6; x += 40)
      if (!document.elementFromPoint(x, y)?.closest("[data-detail]")) under++;
  return {
    ก่อน: was,
    ตอนเปิด: __shape(),
    ขอบขวาตรงคลัง: Math.round(w.right - d.right),
    สูงต่างจากคลัง: Math.round(w.height - d.height),
    โดนทับ: under,
    ...__lost(),
  };
});
check(
  "แผงรายละเอียดทับบนคลัง คลังกว้างเท่าเดิม ไม่มีอะไรทับแผง",
  over.ก่อน.กว้าง === over.ตอนเปิด.กว้าง &&
    over.ก่อน.ต่อแถว === over.ตอนเปิด.ต่อแถว &&
    !over.ขอบขวาตรงคลัง &&
    !over.สูงต่างจากคลัง &&
    !over.โดนทับ &&
    !over.สร้างทับใบเดิม,
  over,
);
if (shots) await p.screenshot({ path: join(shots, "6-แผงทับบนคลัง.png") });
await p.evaluate(() => document.querySelector('[data-pageslot="adult"] [data-detailclose]').click());
await p.waitForTimeout(400);
const wideRow = await p.evaluate(() => (__keep(), __shape()));
await p.setViewportSize({ width: 1250, height: 1000 });
await p.waitForTimeout(700);
const thin = await p.evaluate(() => ({ ...__shape(), ...__lost() }));
await p.evaluate(() => __keep());
await p.setViewportSize({ width: 1600, height: 1000 });
await p.waitForTimeout(700);
const wideAgain = await p.evaluate(() => ({ ...__shape(), ...__lost() }));
check(
  "หน้าต่างแคบลงแล้วกว้างกลับ จำนวนต่อแถวเปลี่ยน แต่ไม่มีการ์ดใบไหนถูกสร้างใหม่",
  thin.ต่อแถว < wideRow.ต่อแถว &&
    wideAgain.ต่อแถว === wideRow.ต่อแถว &&
    [thin, wideAgain].every((x) => x.อยู่ต่อ > 10 && !x.สร้างทับใบเดิม),
  { wideRow, thin, wideAgain },
);
const style = await p.evaluate(() => {
  const s = [...document.querySelectorAll("[data-javgrid]")].find((x) => x.clientWidth),
    v = (e, k) => getComputedStyle(e).getPropertyValue(k).trim(),
    b = s.querySelector(".book");
  return {
    การ์ดได้ค่า: !!v(b, "--bw"),
    ปกได้ค่า: !!v(b.querySelector(".cover"), "--bh"),
    ชื่อไม่ได้รับ: !v(b.querySelector(".bn1"), "--bw"),
    แถวไกลสูง: Math.round(
      [...s.querySelectorAll("[data-rowend][data-far]:not([data-day])")]
        .find((e) => !e.style.height)
        .getBoundingClientRect().height,
    ),
    ตั้งไว้: v(s, "--shelf-rowh"),
  };
});
check(
  "ขนาดปกถึงเฉพาะการ์ดกับปก แถวไกลสูงเท่าแถวจริง",
  style.การ์ดได้ค่า && style.ปกได้ค่า && style.ชื่อไม่ได้รับ && Math.abs(style.แถวไกลสูง - parseFloat(style.ตั้งไว้)) <= 1,
  style,
);
check("ไม่มีข้อผิดพลาดบนหน้า", !p.errs.length, p.errs);
await p.close();

const q = await open("reduce");
const calm = await q.evaluate(async () => {
  await __go("คลังหนังผู้ใหญ่");
  const w = __wrap();
  const wait = w.querySelectorAll(".book[data-wait]").length;
  w.scrollTop += w.clientHeight;
  await __frames(3);
  return { รอ: wait, ขยับหรือจาง: __seen().filter((x) => x.run || x.o < 1).length };
});
check("Windows ปิดภาพเคลื่อนไหวไว้ ไม่ซ่อนและไม่เล่น", !calm.รอ && !calm.ขยับหรือจาง, calm);
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
