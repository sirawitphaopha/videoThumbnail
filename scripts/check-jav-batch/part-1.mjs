// part-1 · ส่วนหนึ่งของ check-jav-batch.mjs บรรทัด 1 ถึง 277 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ชุดข้อ 584 ข้อความดึงไม่สำเร็จ ชื่อสี่บรรทัด ป้ายรุ่นสี การ์ดสามช่อง ปกใหญ่ ภาพลอย ปุ่มดึง หาชื่อนักแสดง เมนูคลิกขวาช่องรหัส Uncensored หน้าต่างตั้งค่าปก หน้าต่างเปิดเว็บ · จอ 1920 × 1032 แบบที่พี่กันใช้ · หน้าต่าง 1280 × 800
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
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
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(new globalThis.URL("../check-jav-batch.mjs", import.meta.url).href)("playwright");

const N = 8;
const codes = Array.from({ length: N }, (_, i) => `ABC-${String(101 + i).padStart(3, "0")}`);
// ชื่อไฟล์ยาวแบบในคลังจริง รหัสอยู่ต้นชื่อ ตัวสุดท้ายเขียนรหัสไม่มีขีด
const names = codes.map(
  (c, i) =>
    `${i === 0 ? "[Reducing Mosaic]" : ""}${i === N - 1 ? c.replace("-", "") : c} The Most Beautiful Woman In The History Of The Girl World And The Ultimate Voluptuous Body Makes Her Debut Part ${i + 1}`,
);
// เรื่องที่ 3 เขียน Debutante ไม่ใช่ป้าย debut ส่วนเรื่องอื่นมีคำ Debut ทั้งคำ (ข้อ 584.24)
names[2] = names[2].replace("Debut Part", "Debutante Part");

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};

async function open(vw, vh) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: vw, height: vh } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(
    ([codes, names]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      window.__fxOver ??= {};
      window.__codes = codes;
      window.__names = names;
      window.__fetches = [];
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
      window.__fxOver.jav_meta_list = new AF("a", "return [];");
      window.__fxOver.jav_cover_list = new AF("a", "return [];");
      window.__fxOver.jav_parse_code = new AF(
        "a",
        "const m = a.filename.match(/([A-Z]+)-?(\\d+)/); return { code: m ? m[1] + '-' + m[2] : '', confidence: 'exact', tags: [...(a.filename.includes('Reducing') ? ['reduced-mosaic', 'uncensored'] : []), ...(/Debut(?!ante)/.test(a.filename) ? ['debut'] : [])] };",
      );
      window.__fxOver.jav_parse_codes = new AF(
        "a",
        "return Promise.all(a.filenames.map((filename) => window.__TAURI_INTERNALS__.invoke('jav_parse_code', { filename })));",
      );
      window.__fxOver.jav_fetch_one = new AF(
        "a",
        `window.__fetches.push(a.code); await new Promise((r) => setTimeout(r, 700));
      if (a.code === "ABC-108") throw "ดึงข้อมูล ABC-108 ไม่สำเร็จ (r18.dev: curl: (22) The requested URL returned error: 404 · JavDB: ไม่พบรหัส ABC-108 บน JavDB · JavLibrary: ไม่พบรหัส ABC-108 บน JavLibrary) · ใช้เวลา r18.dev 1.0 · JavDB 2.0 · JavLibrary 3.0 วินาที";
      const noCast = a.code === "ABC-102";
      return { movieId: a.movieId, code: a.code, titleOrig: "ぽっちゃりかわいい女芸人は業界みんなの肉オナホとして遊ばれる 射精後チ●ポも追撃フェラでまた顔射させてくれる学園アイドル " + a.code, titleEn: "Middle-aged Men Are Dangerous An Innocent Young Girl Gets Covered By Them As If It Were The Most Natural Thing In The World " + a.code,
        releaseDate: "2024-01-01", studio: "Studio", label: "", series: "", director: "", actresses: noCast ? [] : [{ name: "Aoi Rena", romaji: "Aoi Rena", kanji: "", aliases: [] }], tags: ["kawaii"], coverUrl: "", source: "r18.dev", updatedAt: "" };`,
      );
      window.__fxOver.get_library = new AF(
        "a",
        `
      const r = await window.__fxOverBase.get_library(a);
      const base = r.movies[0];
      const ms = window.__codes.map((c, i) => ({ ...structuredClone(base), video: i === 0 ? "1920 × 1080 H.264" : i === 1 ? "1280 × 720 H.264" : null, id: "j" + i, name: window.__names[i], ext: "mp4", path: "D:\\\\AV\\\\" + window.__names[i] + ".mp4", root: "D:\\\\AV" }));
      return { ...r, movies: [...r.movies, ...ms], folders: [...r.folders, { path: "D:\\\\AV", ok: true, count: ms.length, error: null }] };`,
      );
      window.__fxOver.get_settings = new AF(
        "a",
        `
      const r = await window.__fxOverBase.get_settings(a);
      Object.assign(r.settings, { adultFolders: ["D:\\\\AV"], javNameMode: "romaji", viewMode: "grid", javOnlineEnabled: true });
      window.__S = r.settings;
      return r;`,
      );
      window.__fxOver.set_settings = new AF("a", "Object.assign(window.__S, a.patch); return window.__S;");
    },
    [codes, names],
  );
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    const x = [...document.querySelectorAll("[data-navbar] button")].find(
      (y) => y.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่",
    );
    x?.click();
  });
  await p.waitForSelector("[data-jav-bar]");
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    const x = [...document.querySelectorAll("button")].find(
      (y) => y.offsetParent && y.textContent.trim().startsWith("ดึงข้อมูลจากรหัส"),
    );
    x?.click();
  });
  await p.waitForSelector("[data-jav-batch-wrap] [data-jav-src]");
  await p.waitForTimeout(500);
  return { b, p, errs };
}

const measure = (p) =>
  p.evaluate(() => {
    const dlg = document.querySelector("[role=dialog]:has([data-jav-batch-wrap])");
    const wrap = dlg.querySelector("[data-jav-batch-wrap]");
    const wr = wrap.getBoundingClientRect();
    const ths = [...wrap.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect());
    const srcs = [...wrap.querySelectorAll("[data-jav-src] .jsrc-in")];
    const lh = srcs.length ? parseFloat(getComputedStyle(srcs[0]).lineHeight) : 0;
    const rowsSeen = [...wrap.querySelectorAll("[data-jav-src]")].filter((td) => {
      const r = td.getBoundingClientRect();
      return r.top >= wr.top - 1 && r.bottom <= wr.bottom + 1;
    }).length;
    const titles = [...wrap.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]")].map((d) => ({
      ja: d.hasAttribute("data-jav-title-ja"),
      h: d.getBoundingClientRect().height,
      lh: parseFloat(getComputedStyle(d).lineHeight),
      right: d.getBoundingClientRect().right,
    }));
    const rowGap = Math.max(
      0,
      ...[...wrap.querySelectorAll("tbody tr")].map((tr) => {
        const hs = [...tr.children].map((td) => td.getBoundingClientRect().height);
        return Math.max(...hs) - Math.min(...hs);
      }),
    );
    return {
      dlgW: Math.round(dlg.getBoundingClientRect().width),
      dlgH: Math.round(dlg.getBoundingClientRect().height),
      overX: wrap.scrollWidth - wrap.clientWidth,
      wrapRight: wr.right,
      lastThRight: ths.length ? ths[ths.length - 1].right : 0,
      coverTh: [...wrap.querySelectorAll("thead th")].some(
        (th) => th.textContent.trim() === "ปก" && th.getBoundingClientRect().right <= wr.right + 1,
      ),
      srcMaxH: Math.max(...srcs.map((s) => s.getBoundingClientRect().height)),
      srcMinH: Math.min(...srcs.map((s) => s.getBoundingClientRect().height)),
      srcCut: srcs.filter((s) => s.scrollHeight > s.clientHeight + 1).length,
      lh,
      bold: srcs.map((s) => s.querySelector("b")?.textContent ?? ""),
      rowsSeen,
      titles,
      rowGap,
      closeIcon: !!dlg.querySelector("[data-jav-close] svg"),
      emptyCovers: wrap.querySelectorAll("[data-jav-cover-empty]").length,
    };
  });

// ---------- จอ 1920 × 1032 แบบที่พี่กันใช้ ----------
{
  const { b, p, errs } = await open(1920, 1032);
  // ตารางวาดเฉพาะแถวใกล้จอ (BUGS ข้อ 1424.1) เลื่อนลงสุดแล้วเก็บของทุกเรื่องมารวมกัน
  const every = await p.evaluate(async () => {
    const w = document.querySelector("[data-jav-batch-wrap]"),
      out = {};
    for (const at of [0, 1]) {
      w.scrollTop = at * w.scrollHeight;
      await new Promise((r) => setTimeout(r, 200));
      for (const tr of w.querySelectorAll("[data-jav-row]:not([data-far])"))
        out[tr.dataset.javRow] = {
          bold: tr.querySelector(".jsrc-in b")?.textContent ?? "",
          empty: !!tr.querySelector("[data-jav-cover-empty]"),
        };
    }
    w.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 200));
    return Object.values(out);
  });
  const m = await measure(p);
  check("จอ 1920 หน้าต่างกว้างอย่างน้อย 1,500 จุด (เดิม 920)", m.dlgW >= 1500, m.dlgW);
  check("หน้าต่างสูงเกือบเต็มจอ (เกิน 950 จุด)", m.dlgH >= 950, m.dlgH);
  check("ตารางไม่ล้นขวา ไม่มีแถบเลื่อนแนวนอน", m.overX <= 1, m.overX);
  check("คอลัมน์ปกกับคอลัมน์สุดท้ายอยู่ในกรอบตาราง", m.coverTh && m.lastThRight <= m.wrapRight + 1, {
    cover: m.coverTh,
    last: m.lastThRight,
    wrap: m.wrapRight,
  });
  // จองที่สี่บรรทัดทุกเรื่อง ชื่อยาวกว่านั้นขึ้นครบไม่ตัด (BUGS ข้อ 584.2 584.15 · เดิมตัดสองบรรทัดข้อ 580.4)
  check("ชื่อไฟล์จองที่สี่บรรทัดทุกเรื่อง", m.srcMinH >= m.lh * 4 - 1, { min: m.srcMinH, lh: m.lh });
  check("ชื่อไฟล์ขึ้นครบทุกเรื่อง ไม่มีส่วนที่ถูกซ่อน", m.srcCut === 0, m.srcCut);
  // เทียบแบบไม่สนลำดับแถว ชื่อที่ขึ้นต้น [Reducing Mosaic] เรียงคนละที่ (ข้อ 584.3)
  check(
    "ตัวหนาเฉพาะรหัส ทุกเรื่องรวมชื่อที่เขียนรหัสไม่มีขีด",
    every
      .map((x) => x.bold)
      .sort()
      .join(",") === [...codes.slice(0, N - 1), codes[N - 1].replace("-", "")].sort().join(","),
    every,
  );
  // ปกสูง 150 ชื่อจองสี่บรรทัด แถวสูงขึ้นตามที่สั่ง (BUGS ข้อ 584.19 · เกณฑ์เดิม 5 เรื่อง)
  check("เห็นอย่างน้อย 4 เรื่องโดยไม่เลื่อน (เดิมสองเรื่องครึ่ง)", m.rowsSeen >= 4, m.rowsSeen);
  check("ปุ่มปิดมีไอคอน", m.closeIcon);
  check("เรื่องที่ยังไม่มีปกขึ้นกรอบปกว่างครบทุกเรื่อง", every.filter((x) => x.empty).length === 8, every);

  // ดึงทุกเรื่อง ดูความคืบหน้า แล้วกดหยุด
  const fetchBtn = () =>
    p.evaluate(() => {
      const x = [...document.querySelectorAll("[role=dialog] .acts button")][0];
      const v = x.querySelector(".keep > span") ?? x;
      return { t: v.textContent.trim(), w: Math.round(x.getBoundingClientRect().width) };
    });
  await p.evaluate(() => [...document.querySelectorAll("[role=dialog] .acts button")][0].click());
  await p.waitForTimeout(300);
  const s1 = await fetchBtn();
  check("ปุ่มบอกเรื่องที่ 1 จาก 8 กับเวลาที่ผ่านไป", /^ดึงเรื่องที่ 1 จาก 8 ผ่านไป 0:0\d$/.test(s1.t), s1.t);
  check(
    "ระหว่างดึงมีปุ่มหยุดชั่วคราวแทนปุ่มปิด",
    await p.evaluate(() => !!document.querySelector("[data-jav-pause]") && !document.querySelector("[data-jav-close]")),
  );
  await p.waitForTimeout(1700);
  const s2 = await fetchBtn();
  check("ดึงไปแล้วบอกเวลาที่เหลือ", /^ดึงเรื่องที่ [2-5] จาก 8 ผ่านไป 0:0\d เหลือไม่ถึงนาที$/.test(s2.t), s2.t);
  check("ปุ่มกว้างคงที่ตอนตัวเลขเปลี่ยน", Math.abs(s1.w - s2.w) <= 1, [s1.w, s2.w]);
  const s3 = await p.evaluate(async () => {
    const n = window.__fetches.length;
    document.querySelector("[data-jav-pause]").click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.__atStop = n;
    return document.querySelector("[data-jav-fetch]").textContent.trim();
  });
  // หยุดทันที เรื่องที่ค้างอยู่ดึงใหม่ตอนกดดึงต่อ (BUGS ข้อ 1448)
  check("กดหยุดชั่วคราวแล้วขึ้น ดึงต่อ ทันที", /^ดึงต่อ เรื่องที่ \d จาก 8$/.test(s3), s3);
  await p.waitForTimeout(1500);
  const [asked, atStop] = await p.evaluate(() => [window.__fetches.length, window.__atStop]),
    fetched = asked - 1;
  check("หยุดแล้วไม่เริ่มเรื่องใหม่ ไม่ดึงครบ 8 เรื่อง", asked === atStop && asked < 8, { fetched, atStop });
  const after = await p.evaluate(() => ({
    close: !!document.querySelector("[data-jav-close] svg"),
    stop: !!document.querySelector("[data-jav-pause]"),
    confirm: document.querySelector("[data-jav-confirm]")?.textContent.trim(),
  }));
  check(
    "หยุดแล้วกลับเป็นปุ่มปิด เรื่องที่ได้แล้วยังเลือกบันทึกได้",
    after.close && !after.stop && after.confirm === `ยืนยันที่เลือก (${fetched})`,
    after,
  );
  const m2 = await measure(p);
  check(
    "เรื่องที่ดึงแล้วมีชื่อญี่ปุ่นกับชื่ออังกฤษในช่องข้อมูล",
    m2.titles.filter((x) => x.ja).length === fetched && m2.titles.filter((x) => !x.ja).length === fetched,
    m2.titles.length,
  );
  check(
    "ชื่อญี่ปุ่นกับอังกฤษไม่เกินสองบรรทัด ไม่ล้นขวา",
    m2.titles.every((x) => x.h <= x.lh * 2 + 2 && x.right <= m2.wrapRight + 1),
    m2.titles,
  );
  check("ทุกช่องในแถวสูงเท่ากัน เส้นใต้แถวไม่ขาด", m2.rowGap <= 1, m2.rowGap);
  await p
    .locator("[role=dialog]:has([data-jav-batch-wrap])")
    .screenshot({ path: "docs/report-2026-12-14/580-ดึงข้อมูลจากรหัส-1920.png" })
    .catch(() => {});
  check("ไม่มีข้อผิดพลาดในหน้า (จอ 1920)", errs.length === 0, errs);
  await b.close();
}

// ---------- หน้าต่าง 1280 × 800 ----------
{
  const { b, p, errs } = await open(1280, 800);
  const m = await measure(p);
  check("หน้าต่าง 1280 ตารางไม่ล้นขวา", m.overX <= 1, m.overX);
  check("หน้าต่าง 1280 คอลัมน์ปกอยู่ในกรอบตาราง", m.coverTh && m.lastThRight <= m.wrapRight + 1, {
    last: m.lastThRight,
    wrap: m.wrapRight,
  });
  // ปกสูงขึ้นเป็น 120 ชื่อจองสี่บรรทัด แถวสูงขึ้น (BUGS ข้อ 584.2 584.5 · เดิมเกณฑ์ 4 เรื่อง)
  check("หน้าต่าง 1280 เห็นอย่างน้อย 3 เรื่อง", m.rowsSeen >= 3, m.rowsSeen);
  await p
    .locator("[role=dialog]:has([data-jav-batch-wrap])")
    .screenshot({ path: "docs/report-2026-12-14/580-ดึงข้อมูลจากรหัส-1280.png" })
    .catch(() => {});
  check("ไม่มีข้อผิดพลาดในหน้า (หน้าต่าง 1280)", errs.length === 0, errs);
  await b.close();
}

export { spawn, createRequire, BASE, URL, up, vite, chromium, N, codes, names, results, check, open, measure };
