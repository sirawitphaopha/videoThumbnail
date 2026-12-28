// ตัวตรวจ BUGS ข้อ 694 ถึง 697 ในระบบจำลอง ไม่ต้องเปิดโปรแกรม
//   694 การ์ดแก้ปกที่ถูกบีบในหน้าตรวจทานปก · ตัวเลือกสัดส่วนจริงกับตัดขอบ 2 : 3 ตรวจด้วยฟังก์ชันคำนวณกรอบ (ส่วนทำรูปจริงอยู่เทส Rust auto_crop_keeps_true_ratio)
//   695 เลือกหนังในหน้าดูหนังแล้วเล่นทันที   696 ดับเบิลคลิกที่ภาพเข้าออกเต็มจอ คลิกเดียวหยุดเล่นเหมือนเดิม
//   697 หน้าต่างไฟล์ที่จัดบรรทัดแล้วในหน้าตั้งค่า หัวข้อบรรทัดโค้ด
// node scripts/check-bugs-694.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { readFileSync } from "fs";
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
  b = await chromium.launch(),
  shots = process.argv[2];
let pass = 0,
  fail = 0;
const check = (name, ok, got = "") => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${typeof got === "string" ? got : JSON.stringify(got)}`}`,
  );
};

async function open(size = { width: 1280, height: 800 }) {
  const p = await b.newPage({ viewport: size });
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  await p.addInitScript(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__log = [];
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
    const rec = (code, squeezed) =>
      `{ code: "${code}", movieId: "${code}", movieIds: ["${code}"], digital: "D:\\\\ปก\\\\${code}.jpg", dvd: null, chosen: "digital", x: 0.526, w: 0.474, method: "spine", confident: true, confirmed: true, linked: true, squeezed: ${squeezed}, note: "", cands: [] }`;
    window.__sq = ["ABC-001", "ABC-002"];
    const all = {
      jav_cover_list: `return [${rec("ABC-001", 'window.__sq.includes("ABC-001")')}, ${rec("ABC-002", 'window.__sq.includes("ABC-002")')}, ${rec("ABC-003", "false")}];`,
      jav_cover_link:
        "window.__sq = window.__sq.filter((c) => c !== a.code); return (await window.__fxOver.jav_cover_list({})).find((r) => r.code === a.code);",
      jav_local_covers: "return {};",
      get_settings:
        "const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ['D:\\\\AV'] }); return r;",
      mpv_watch_open: "return window.__fxOverBase.mpv_watch_open(a);",
      mpv_watch_pause: "return window.__fxOverBase.mpv_watch_pause(a);",
    };
    for (const [c, code] of Object.entries(all))
      window.__fxOver[c] = new AF(
        "a",
        `window.__log.push([${JSON.stringify(c)}, structuredClone(a ?? null)]); ${code}`,
      );
  });
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  p.nav = async (t) => {
    await p.evaluate(
      (x) =>
        [...document.querySelectorAll("[data-navbar] button")]
          .find((y) => y.querySelector(".navtxt")?.textContent.trim() === x)
          ?.click(),
      t,
    );
    await p.waitForTimeout(600);
  };
  p.logs = (c) => p.evaluate((x) => window.__log.filter(([n]) => n === x).map(([, a]) => a), c);
  return p;
}

/* ---------------------------------------------------------------- 694 */
{
  const p = await open();
  await p.nav("ตั้งค่า");
  await p.click('[data-setnav="adultCovers"]');
  await p.waitForSelector("[data-jcov-squeezed]");
  const t = await p.evaluate(() => document.querySelector("[data-jcov-squeezed]").innerText.replace(/\s+/g, " "));
  check(
    "694 มีปกที่ถูกบีบ ขึ้นการ์ดบอกจำนวนเฉพาะเรื่องที่ถูกบีบ",
    t.includes("ปก 2 เรื่องถูกบีบหรือโดนตัดขอบ") && t.includes("แก้ทั้งหมด (2)"),
    t.slice(0, 60),
  );
  if (shots) await p.locator("[data-jcov-squeezed]").screenshot({ path: `${shots}/694-การ์ด.png` });
  await p.click("[data-jcov-fix]");
  await p.waitForTimeout(900);
  check(
    "694 กดแก้ ทำใหม่เฉพาะสองเรื่องนั้น",
    JSON.stringify((await p.logs("jav_cover_link")).map((a) => a.code)) === '["ABC-001","ABC-002"]',
    (await p.logs("jav_cover_link")).map((a) => a.code),
  );
  check("694 แก้แล้วการ์ดหาย", !(await p.evaluate(() => !!document.querySelector("[data-jcov-squeezed]"))));
  const c = await p.evaluate(async () => {
    const m = await import("/src/components/crop/cropCalc.ts"),
      info = { width: 800, height: 538 },
      geo = { rotate: 0, flip: false, mode: "free", x: 0.526, y: 0, w: 0.474, h: 1, pad: "#fff" };
    const ar = m.freeRatio(geo, info),
      v = m.fromGeo(geo, info, ar),
      A = m.layout(info, v, ar),
      v2 = m.fitInside(info, v, ar, m.TALL),
      B = m.layout(info, v2, m.TALL);
    return { ar, ก่อน: [A.nx, A.ny, A.nw, A.nh], หลัง: [B.nx, B.ny, B.nw, B.nh], สัดส่วน: (B.nw * 800) / (B.nh * 538) };
  });
  const [x, y, w, h] = c.หลัง,
    [X, Y, WW, HH] = c.ก่อน,
    e = 0.002;
  check(
    "694 เปิดมาได้กรอบสัดส่วนจริงของปกหน้า",
    Math.abs(c.ar - 0.705) < 0.002 && Math.abs(X - 0.526) < e && Math.abs(WW - 0.474) < e,
    +c.ar.toFixed(3),
  );
  check(
    "694 เลือกตัดขอบ 2 : 3 กรอบอยู่ในปกหน้า ไม่กินสัน",
    Math.abs(c.สัดส่วน - 2 / 3) < 0.002 && x >= X - e && x + w <= X + WW + e && y >= Y - e && y + h <= Y + HH + e,
    c.หลัง.map((n) => +n.toFixed(3)),
  );
  await p.close();
}
/* ---------------------------------------------------------------- 694.4 ถึง 694.6 698 */
// โฟลเดอร์หนังตั้งไว้ทั้งคลังปกติและคลังผู้ใหญ่ หนังต้องไปคลังผู้ใหญ่ · สามเรื่องแรกปก 0.705 จัตุรัส 0.751 คอลัมน์ต้องตรงกันทุกแถว
for (const size of [
  { width: 1280, height: 800 },
  { width: 2560, height: 1440 },
]) {
  const p = await open(size),
    at = `ที่ ${size.width}`;
  const prep = (both, orient = "tall") =>
    p.addInitScript(
      ({ both, orient }) => {
        const AF = Object.getPrototypeOf(async function () {}).constructor;
        window.__fxOver.get_settings = new AF(
          "a",
          `const r = await window.__fxOverBase.get_settings(a), l = await window.__fxOverBase.get_library({}), f = [...new Set(l.movies.map((m) => m.path.slice(0, m.path.lastIndexOf(String.fromCharCode(92)))))]; Object.assign(r.settings, { folders: f, adultFolders: ${both} ? f : [], coverOrient: "${orient}", viewMode: "grid" }); return r;`,
        );
        window.__fxOver.get_library = new AF(
          "a",
          `const r = structuredClone(await window.__fxOverBase.get_library(a)); const t = r.movies.filter((m) => m.thumb || m.linked?.length); for (const m of r.movies) Object.assign(m, { thumb: t[0]?.thumb ?? t[0]?.linked?.[0]?.thumb, linked: [], thumb2: null, coverAspect: ${orient === "wide" ? 1.487 : 0.705} }); r.movies[1].coverAspect = 1; r.movies[2].coverAspect = 0.751; Object.assign(r.movies[3], { id: "ABC-002", linked: [{ orient: "tall", source: "x.jpg", geo: null, store: "beside", file: null, owned: false, sha256: null, appCopy: null, thumb: r.movies[3].thumb, aspect: 0.705, at: 0, cropped: false }] }); r.movies[4].linked = ["tall", "wide"].map((orient) => ({ ...r.movies[3].linked[0], orient, store: "link", thumb: r.movies[3].thumb + (orient === "wide" ? "#w" : ""), aspect: orient === "wide" ? 1.487 : 0.705 })); r.movies[4].name = "สองปก"; Object.assign(r.movies[5], { error: "อ่านข้อมูลไฟล์ไม่ได้", size: 0, coverAspect: 1 }); r.movies[5].name = "ไฟล์ว่าง"; return r;`,
        );
      },
      { both, orient },
    );
  const look = () =>
    p.evaluate(() => {
      // แถวคือการ์ดที่อยู่ก่อนตัวปิดแถวแต่ละตัว (BUGS ข้อ 1012.3)
      const lines = [...document.querySelectorAll("[data-shelf]")]
        .filter((e) => e.offsetParent)
        .flatMap((s) =>
          [...s.children]
            .filter((e) => !e.matches(".shelf-day"))
            .reduce((l, e) => (e.hasAttribute("data-rowend") ? l.push([]) : l.at(-1).push(e), l), [[]]),
        )
        .filter((l) => l.length);
      const rows = lines.map((l) =>
          l
            .filter((k) => !k.hasAttribute("data-skel"))
            .map((k) => {
              const e = k.querySelector(".cover");
              const b = e.getBoundingClientRect();
              return {
                x: b.x,
                w: b.width,
                r: b.width / b.height,
                fit: getComputedStyle(e.querySelector("img") ?? e).objectFit,
              };
            }),
        ),
        all = rows.flat();
      let off = 0;
      for (const r of rows)
        r.forEach((c, i) => {
          if (rows[0][i] && Math.abs(rows[0][i].x - c.x) > 0.6) off++;
        });
      return {
        แถว: rows.map((r) => r.length),
        กว้างต่างกัน: all.length ? +(Math.max(...all.map((c) => c.w)) - Math.min(...all.map((c) => c.w))).toFixed(2) : 0,
        สัดส่วน: all.length ? +all[0].r.toFixed(3) : 0,
        คอลัมน์ไม่ตรง: off,
        ย่อเต็มใบ: all.filter((c) => c.fit === "contain").length,
        ชั้นผู้ใหญ่: !![...document.querySelectorAll("[data-javgrid]")].find((e) => e.offsetParent),
      };
    });
  await prep(true);
  await p.reload();
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1500);
  await p.nav("คลังหนังผู้ใหญ่");
  await p.waitForTimeout(900);
  const a = await look();
  check(`698 โฟลเดอร์ตั้งไว้สองคลัง หนังขึ้นคลังผู้ใหญ่ ${at}`, a.แถว.length > 0 && a.ชั้นผู้ใหญ่, a.แถว);
  check(
    `694.5 ช่องปก 0.705 เท่ากันทุกใบ คอลัมน์ตรงทุกแถว ${at}`,
    Math.abs(a.สัดส่วน - 0.705) < 0.003 && a.กว้างต่างกัน < 0.6 && a.คอลัมน์ไม่ตรง === 0,
    a,
  );
  check(`694.5 ปกจัตุรัสกับ 0.751 ย่อเต็มใบ ไม่ตัดขอบ ${at}`, a.ย่อเต็มใบ === 3, a.ย่อเต็มใบ);
  const brk = await p.evaluate(() =>
    [...document.querySelectorAll("[data-broken]")]
      .filter((e) => e.offsetParent)
      .map((e) => [
        e.closest(".book").dataset.movie,
        /0 ไบต์/.test(e.title),
        !!e.closest(".book").querySelector(".b-bad"),
      ]),
  );
  check(`706 ไฟล์ว่างขึ้นป้ายอ่านไฟล์ไม่ได้กับจุดแดง เฉพาะเรื่องนั้น ${at}`, JSON.stringify(brk) === '[["ไฟล์ว่าง",true,true]]', brk);
  const tops = [];
  for (const n of ["สองปก", "ไฟล์ว่าง"]) {
    // แผงทับบนคลัง ปกที่อยู่ใต้แผงกดไม่ได้จนกว่าจะปิด (BUGS ข้อ 1023)
    await p.evaluate(() => document.querySelector("[data-detailclose]")?.click());
    await p.waitForTimeout(300);
    await p.click(`[data-javgrid] .book[data-movie="${n}"]`);
    await p.waitForTimeout(400);
    // แถวปุ่มใต้ปกมีเฉพาะเรื่องที่จับคู่ปกไว้ หักออก ที่ต้องเท่ากันคือช่องปก
    tops.push(
      await p.evaluate(() => {
        const d = document.querySelector(".detail"),
          t = d.querySelector(".dcover-tools");
        const row = t
          ? t.getBoundingClientRect().bottom - d.querySelector(".dcover").getBoundingClientRect().bottom
          : 0;
        return Math.round(d.querySelector(".fname").getBoundingClientRect().top - row);
      }),
    );
  }
  check(`705 ชื่อเรื่องอยู่ที่เดิม ทั้งปกปกติและปกจัตุรัส ${at}`, tops[0] === tops[1], tops);
  await p.evaluate(() => document.querySelector("[data-detailclose]").click());
  await p.waitForTimeout(300);
  await p.click('[data-javgrid] .book[data-movie="สองปก"]');
  await p.waitForSelector("[data-dcover-next]");
  await p.mouse.move(5, 5);
  await p.waitForTimeout(400);
  const op = () => p.evaluate(() => +getComputedStyle(document.querySelector("[data-dcover-next]")).opacity),
    o0 = await op();
  await p.hover(".dcover .dposter");
  await p.waitForTimeout(400);
  const o1 = await op(),
    al0 = await p.evaluate(() => document.querySelector("[data-dcover-next]").ariaLabel);
  await p.click("[data-dcover-next]");
  await p.waitForTimeout(400);
  const al1 = await p.evaluate(() => document.querySelector("[data-dcover-next]").ariaLabel);
  check(
    `699.1 ปุ่มสลับรูปจางเห็นเค้าโครง ชี้ที่ปกแล้วชัด กดแล้วสลับได้ ${at}`,
    o0 === 0.3 && o1 === 1 && al0 === "ดูปกนอน" && al1 === "ดูปกตั้ง",
    { ไม่ชี้: o0, ชี้: o1, ก่อน: al0, หลัง: al1 },
  );
  const auto = async () => (await p.logs("jav_cover_link")).map((x) => x.code);
  const l1 = await auto();
  await p.nav("ตั้งค่า");
  await p.nav("คลังหนังผู้ใหญ่");
  await p.waitForTimeout(500);
  check(
    `694.8 เปิดคลังแล้วทำรูปย่อเก่าใหม่ให้เองครั้งเดียว ไม่แตะเรื่องที่เก็บปกเป็นไฟล์ข้างหนัง ${at}`,
    JSON.stringify(l1) === '["ABC-001"]' && (await auto()).length === 1,
    l1,
  );
  await p.nav("ชั้นวางหนัง");
  await p.waitForTimeout(600);
  check(`698 ชั้นวางปกติไม่มีหนังผู้ใหญ่ปน ${at}`, (await look()).แถว.length === 0);
  // ปกนอน ช่อง 1.487 เท่าปกกางทั้งใบ ทุกใบเท่ากัน คอลัมน์ตรง (694.7) คลังปกติปกนอนยัง 16 : 9
  await prep(true, "wide");
  await p.reload();
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1500);
  await p.nav("คลังหนังผู้ใหญ่");
  await p.waitForTimeout(900);
  const wd = await look();
  check(
    `694.7 ปกนอนช่อง 1.487 เท่ากันทุกใบ คอลัมน์ตรงทุกแถว เห็นเต็มใบ ${at}`,
    wd.แถว.length > 0 && Math.abs(wd.สัดส่วน - 800 / 538) < 0.005 && wd.กว้างต่างกัน < 0.6 && wd.คอลัมน์ไม่ตรง === 0,
    wd,
  );
  await prep(false);
  await p.reload();
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1500);
  await p.nav("ชั้นวางหนัง");
  await p.waitForTimeout(600);
  const n = await look();
  check(
    `694.6 ชั้นวางปกติยังเป็น 2 : 3 ใช้หน้าชั้นเดิม ${at}`,
    n.แถว.length > 0 && Math.abs(n.สัดส่วน - 2 / 3) < 0.003 && !n.ชั้นผู้ใหญ่ && n.ย่อเต็มใบ === 0,
    n,
  );
  check(`694.6 ไม่มีข้อผิดพลาดของหน้า ${at}`, p.errs.length === 0, p.errs);
  await p.close();
}
/* ---------------------------------------------------------------- 695 696 */
{
  const p = await open();
  await p.evaluate(() => localStorage.setItem("watch-recent", JSON.stringify(["D:\\หนัง\\ดาวเหนือ (2023).mkv"])));
  await p.nav("ดูหนัง");
  await p.click("[data-wrecent]");
  await p.waitForTimeout(1500);
  const o = await p.logs("mpv_watch_open");
  check(
    "695 กดหนังที่เปิดล่าสุด เล่นทันที",
    o.length === 1 && o[0].req.play === true && (await p.evaluate(() => window.__watch().playing)),
  );
  const st = () =>
      p.evaluate(() => ({ full: !!document.querySelector("[data-watch].wfull"), play: window.__watch().playing })),
    box = await p.evaluate(() => {
      const r = document.querySelector("[data-vframe]").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
  await p.mouse.click(box.x, box.y);
  await p.waitForTimeout(500);
  const s1 = await st();
  check("696 คลิกเดียวหยุดเล่น ไม่เต็มจอ", !s1.play && !s1.full, s1);
  await p.mouse.click(box.x, box.y);
  await p.waitForTimeout(700);
  const s2 = await st();
  check("696 คลิกเดียวอีกครั้งเล่นต่อ", s2.play && !s2.full, s2);
  await p.mouse.dblclick(box.x, box.y);
  await p.waitForTimeout(700);
  const s3 = await st();
  check("696 ดับเบิลคลิกเต็มจอ หนังยังเล่นต่อ", s3.full && s3.play, s3);
  await p.mouse.dblclick(640, 350);
  await p.waitForTimeout(700);
  const s4 = await st();
  check("696 ดับเบิลคลิกอีกครั้งออกจากเต็มจอ หนังยังเล่นต่อ", !s4.full && s4.play, s4);
  await p.close();
  const q = await open();
  await q.nav("ดูหนัง");
  await q.click("[data-wshelf] >> nth=0");
  await q.waitForTimeout(1200);
  check("695 เลือกจากชั้นวางในหน้านี้ก็เล่นทันที", (await q.logs("mpv_watch_open"))[0]?.req.play === true);
  await q.close();
}
/* ---------------------------------------------------------------- 697 */
for (const size of [
  { width: 1280, height: 800 },
  { width: 2560, height: 1440 },
]) {
  const st = JSON.parse(readFileSync("src/pages/settings/lines/fmtStatus.json", "utf8")).rust,
    done = st.filter((r) => r.at).length;
  const p = await open(size),
    at = `ที่ ${size.width}`;
  await p.nav("ตั้งค่า");
  await p.click('[data-setnav="lines"]');
  await p.click("[data-fmt-open]");
  await p.waitForSelector("[data-fmt-board]");
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const d = document.querySelector("[data-fmt-board]").closest(".dlg"),
      q = d.getBoundingClientRect(),
      cut = [...d.querySelectorAll(".lst-tile b, .lst-tile em, .fmb-name, .fmb-num, h4")]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.textContent);
    return {
      done: d.querySelector("[data-fmt-done] b").textContent,
      fit: q.top >= 0 && q.bottom <= innerHeight && q.right <= innerWidth,
      cut,
      rows: d.querySelectorAll("[data-fmt-file]").length,
      bars: d.querySelectorAll("[data-fmt-dir]").length,
      list: d.querySelector(".fmb-list").clientHeight,
    };
  });
  check(`697 จำนวนที่จัดแล้วกับรายชื่อตรงข้อมูล ${at}`, r.done.startsWith(done.toLocaleString("en-US")) && r.rows === done, {
    จัดแล้ว: r.done,
    แถว: r.rows,
  });
  check(
    `697 หน้าต่างพอดีจอ ข้อความไม่โดนตัด ${at}`,
    r.fit && !r.cut.length && r.list >= 120,
    r.cut.length ? r.cut : `รายชื่อสูง ${r.list}`,
  );
  if (shots) await p.locator(".dlg:has([data-fmt-board])").screenshot({ path: `${shots}/697-${size.width}.png` });
  if (size.width === 1280) {
    await p.click('[data-fmt-dir="cover"]');
    await p.waitForTimeout(200);
    const only = await p.evaluate(() =>
      [...document.querySelectorAll("[data-fmt-file]")].map((x) => x.dataset.fmtFile),
    );
    check(
      "697 กดโฟลเดอร์ cover เหลือเฉพาะของโฟลเดอร์นั้น",
      only.length > 0 && only.every((f) => f.startsWith("cover/")),
      only.length,
    );
    await p.hover("[data-fmt-chart]");
    await p.waitForTimeout(200);
    check(
      "697 ชี้กราฟแล้วบอกจำนวนกับวันที่",
      /ไฟล์/.test(await p.evaluate(() => document.querySelector("[data-fmt-tip]")?.textContent ?? "")),
    );
    await p.click('.fmb-bar button:has-text("ยังไม่จัด")');
    await p.click('[data-fmt-dir="cover"]');
    await p.waitForTimeout(250);
    check(
      "697 สลับดูไฟล์ที่ยังไม่จัดได้",
      (await p.evaluate(() => document.querySelectorAll("[data-fmt-file]").length)) === st.length - done,
    );
    await p.keyboard.press("Escape");
    await p.waitForTimeout(250);
    check("697 กด Esc ปิดหน้าต่าง", !(await p.evaluate(() => !!document.querySelector("[data-fmt-board]"))));
    check("697 ไม่มีข้อผิดพลาดของหน้า", p.errs.length === 0, p.errs);
  }
  await p.close();
}
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
