// ตัวตรวจหน้าดูหนัง ไม่มีคำว่าอ่านเฟรม แถบล่างตอนเต็มจอทับบนภาพ ปิดหนังแล้วออกจากเต็มจอ (BUGS ข้อ 695.1 701 702)
// node scripts/check-watch-full.mjs · ระบบจำลอง ไม่ต้องเปิดโปรแกรม ตรวจที่ 1280 × 800 กับ 2560 × 1440
// ช่องที่เจาะในภาพของ mpv ดูจากคำสั่ง mpv_holes ที่หน้าจอส่ง · ภาพจริงของ mpv ต้องลองในโปรแกรมจริง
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
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${JSON.stringify(got)}`}`);
};
for (const size of [
  { width: 1280, height: 800 },
  { width: 2560, height: 1440 },
]) {
  const p = await b.newPage({ viewport: size }),
    at = `ที่ ${size.width}`,
    errs = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver = {};
    window.__holes = [];
    window.__fullDry = () => {};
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
    // ตารางเวลาของเฟรมมาช้า 4 วินาที หน้าจอระหว่างนั้นต้องไม่พูดถึงการอ่านเฟรม
    window.__fxOver.vid_table = new AF(
      "a",
      "await new Promise((r) => setTimeout(r, 4000)); return window.__fxOverBase.vid_table(a);",
    );
    window.__fxOver.mpv_holes = new AF("a", "window.__holes = a.holes; return null;");
    localStorage.setItem("watch-recent", JSON.stringify(["D:\\หนัง\\ดาวเหนือ (2023).mkv"]));
  });
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  // เปิดหัวข้อเมนูคลิกขวาในหน้าตั้งค่าไว้ก่อน มีเมนูตัวอย่างของหน้าดูหนังค้างอยู่ในหน้าที่ซ่อน แถบตอนเต็มจอต้องยังขึ้น (BUGS ข้อ 710)
  const go = (t) =>
    p.evaluate(
      (n) =>
        [...document.querySelectorAll("[data-navbar] button")]
          .find((x) => x.querySelector(".navtxt")?.textContent.trim() === n)
          ?.click(),
      t,
    );
  await go("ตั้งค่า");
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('[data-setnav="ctxmenu"]').click());
  await p.waitForTimeout(700);
  check(
    `710 มีเมนูตัวอย่างของหน้าดูหนังค้างอยู่ในหน้าตั้งค่า (ตัวคุม) ${at}`,
    await p.evaluate(() => !!document.querySelector("[data-watchmenu]")),
  );
  await go("ดูหนัง");
  await p.waitForTimeout(300);
  await p.click("[data-wrecent]");
  await p.waitForTimeout(900);
  const early = await p.evaluate(() => ({
    load: window.__watch().load,
    playing: window.__watch().playing,
    text: document.body.innerText.match(/[^\n]*(อ่านเฟรม|อ่านเวลาของ|ทุกเฟรม)[^\n]*/)?.[0] ?? "",
    tip:
      [...document.querySelectorAll("[data-watch] [title]")]
        .map((e) => e.title)
        .find((t) => /อ่านเฟรม|กำลังอ่าน/.test(t)) ?? "",
  }));
  check(
    `695.1 หนังเล่นแล้วระหว่างตารางเฟรมยังไม่มา ไม่มีคำว่าอ่านเฟรมทั้งบนจอและตอนชี้ปุ่ม ${at}`,
    early.load === "busy" && early.playing && !early.text && !early.tip,
    early,
  );
  await p.waitForFunction(() => window.__watch().load === "ok");
  await p.waitForTimeout(300);
  const st = () =>
    p.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect(),
        f = r("[data-vframe]"),
        w = r("[data-wbox]"),
        bar = r("[data-wbar]");
      return {
        full: !!document.querySelector("[data-watch].wfull"),
        f: [f.width, f.height],
        w: [Math.round(w.width), Math.round(w.height)],
        bar: bar.height,
        barTop: bar.top,
      };
    });
  const stuck = await p.evaluate(() => {
    const bar = document.querySelector("[data-wtopbar]").getBoundingClientRect(),
      out = new Set();
    for (let x = bar.left + 1; x < bar.right; x += 6)
      for (const y of [bar.top + 3, bar.top + bar.height / 2, bar.bottom - 3]) {
        const e = document.elementFromPoint(x, y);
        if (e && !e.closest("button") && !e.hasAttribute("data-tauri-drag-region"))
          out.add(e.className?.toString() || e.tagName);
      }
    return [...out];
  });
  check(`1256 เปิดหนังแล้วลากหน้าต่างจากแถบชื่อได้ทุกจุดที่ไม่ใช่ปุ่ม ${at}`, stuck.length === 0, stuck);
  const vbox = await p.evaluate(() => {
      const r = document.querySelector("[data-wvolbox]").getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }),
    vol = () =>
      p.evaluate(() => ({
        at: window.__watch().volume,
        bar: Number(document.querySelector("[data-wvol]").value),
        saved: Number(localStorage.getItem("watch-vol")),
      })),
    v0 = (await vol()).at;
  await p.mouse.move(...vbox);
  for (let i = 0; i < 3; i++) await p.mouse.wheel(0, 100);
  await p.waitForTimeout(200);
  const down = await vol();
  await p.mouse.wheel(0, -100);
  await p.waitForTimeout(200);
  const up1 = await vol();
  check(
    `1249 หมุนล้อบนแถบเสียง ลงสามรอบเบาลง 15 ขึ้นหนึ่งรอบดังขึ้น 5 แถบขยับตามและจำไว้ ${at}`,
    down.at === v0 - 15 && up1.at === v0 - 10 && up1.bar === up1.at && up1.saved === up1.at,
    { v0, down, up1 },
  );
  await p.mouse.wheel(0, -10000);
  await p.waitForTimeout(200);
  const top = (await vol()).at;
  await p.mouse.wheel(0, 10000);
  await p.waitForTimeout(200);
  check(`1249 หมุนสุดทางได้ 150 กับ 0 ไม่เลย ${at}`, top === 150 && (await vol()).at === 0, { top, low: (await vol()).at });
  const fbox = await p.evaluate(() => {
    const r = document.querySelector("[data-vframe]").getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 3];
  });
  await p.mouse.move(...fbox);
  for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -100);
  await p.waitForTimeout(200);
  const onFrame = await vol();
  check(`1249.1 หมุนล้อบนจอหนังสี่รอบดังขึ้น 20 แถบเสียงขยับตาม ${at}`, onFrame.at === 20 && onFrame.bar === 20, onFrame);
  const panel = await p.evaluate(() => {
    const el = document.createElement("div");
    el.dataset.overmpv = "";
    el.id = "fake-panel";
    el.style.cssText = "position:absolute;inset:0;z-index:9";
    document.querySelector("[data-vframe]").append(el);
    return true;
  });
  await p.mouse.wheel(0, -100);
  await p.waitForTimeout(200);
  check(`1249.1 หมุนล้อบนแผงที่ทับจอหนัง เสียงไม่เปลี่ยน ${at}`, panel && (await vol()).at === 20, await vol());
  await p.evaluate(() => document.getElementById("fake-panel").remove());
  const [W, H] = [size.width, size.height],
    c = [W / 2, H / 2];
  await p.mouse.move(...c);
  await p.mouse.dblclick(...c);
  await p.waitForTimeout(500);
  const a = await st();
  check(`701 เต็มจอแล้วแถบล่างซ่อน ภาพเต็มความสูงจอ ${at}`, a.full && a.bar === 0 && a.f[0] === W && a.f[1] === H, a);
  await p.mouse.move(W / 2, H - 4);
  await p.waitForTimeout(250);
  const on = await st(),
    holes = await p.evaluate(() => window.__holes);
  check(
    `701 เมาส์ถึงขอบล่าง แถบขึ้นทับบนภาพ ภาพขนาดเดิม ${at}`,
    on.bar > 40 &&
      on.barTop < H &&
      JSON.stringify(on.f) === JSON.stringify(a.f) &&
      JSON.stringify(on.w) === JSON.stringify(a.w),
    on,
  );
  check(
    `701 เจาะช่องในภาพตรงแถบพอดี ${at}`,
    holes.some((h) => Math.abs(h[3] - Math.ceil(on.bar)) <= 2),
    holes,
  );
  const tl = await p.evaluate(() => {
    const r = document.querySelector("[data-wbar] .wtl-bar").getBoundingClientRect();
    return [r.left + r.width / 3, r.top + r.height / 2];
  });
  await p.mouse.move(...tl);
  await p.waitForTimeout(700);
  const peek = await p.evaluate(() => {
    const k = document.querySelector("[data-wtlpeek]")?.getBoundingClientRect();
    return { top: k?.top, n: window.__holes.length };
  });
  // ภาพตัวอย่างอยู่หน้าต่างลอยของตัวเองแล้ว (mpvHoles.ts BUGS ข้อ 1260) เจาะช่องให้ด้วยช่องจะวิ่งตามเมาส์ไม่ทัน เห็นเป็นกรอบดำ
  check(`701 ภาพตอนชี้เส้นเวลาอยู่เหนือแถบ ไม่เจาะช่องให้ ${at}`, peek.top < on.barTop && peek.n === holes.length, peek);
  await p.mouse.move(tl[0], on.barTop - 30);
  await p.waitForTimeout(60);
  const off = await st(),
    left = await p.evaluate(() => window.__holes.length);
  check(`701 เอาเมาส์ออกจากแถบ หายทันทีใน 0.06 วินาที ช่องปิดตาม ${at}`, off.bar === 0 && left === 0, {
    แถบ: off.bar,
    ช่อง: left,
  });
  // เลื่อนลงช้า ๆ ทีละ 1 จุดผ่านขอบแถบ แล้วเลื่อนกลับขึ้น แถบต้องเปลี่ยนครั้งเดียวต่อเที่ยว
  const slow = async (from, to) => {
    let n = 0,
      was = (await st()).bar > 0;
    for (let y = from; y !== to; y += Math.sign(to - from)) {
      await p.mouse.move(W / 2, y);
      await p.waitForTimeout(12);
      const now = (await st()).bar > 0;
      if (now !== was) n++;
      was = now;
    }
    return n;
  };
  const dn = await slow(H - 110, H - 20),
    upn = await slow(H - 20, H - 110);
  check(`701.1 เลื่อนเมาส์ช้า ๆ ผ่านขอบแถบ แถบไม่กระพริบ ${at}`, dn === 1 && upn === 1, { ลง: dn, ขึ้น: upn });
  // กดเส้นเวลาค้างแล้วลากออกนอกแถบ แถบต้องอยู่จนปล่อย
  await p.mouse.move(...tl);
  await p.mouse.move(W / 2, H - 4);
  await p.waitForTimeout(150);
  await p.mouse.move(...tl);
  await p.mouse.down();
  await p.mouse.move(tl[0] + 40, on.barTop - 60);
  await p.waitForTimeout(120);
  const drag = (await st()).bar;
  await p.mouse.up();
  await p.mouse.move(tl[0] + 41, on.barTop - 90);
  await p.waitForTimeout(80);
  check(`701 ลากเส้นเวลาเลยขอบแถบ แถบอยู่จนปล่อยเมาส์ ${at}`, drag > 40 && (await st()).bar === 0, drag);
  // เมนูคลิกขวาเปิดอยู่ เลื่อนลงไปข้อล่างสุดชิดขอบจอ แถบต้องไม่ขึ้น ปิดเมนูแล้วแถบขึ้นตามเดิม
  await p.mouse.click(c[0], H - 160, { button: "right" });
  await p.waitForTimeout(300);
  let up = 0;
  for (let y = H - 160; y < H - 2; y += 4) {
    await p.mouse.move(c[0] + 20, y);
    await p.waitForTimeout(12);
    if ((await st()).bar > 0) up++;
  }
  await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
  const still = (await st()).full;
  if (!still) {
    await p.mouse.dblclick(...c);
    await p.waitForTimeout(400);
  }
  await p.mouse.move(c[0], H - 10);
  await p.waitForTimeout(150);
  check(`701.2 เลือกข้อล่างสุดในเมนูคลิกขวา แถบไม่ขึ้น ปิดเมนูแล้วแถบขึ้นได้ ${at}`, up === 0 && (await st()).bar > 40, {
    ขึ้นระหว่างเลือก: up,
  });
  await p.mouse.move(...c);
  await p.waitForTimeout(100);
  await p.mouse.click(c[0], c[1], { button: "right" });
  await p.waitForTimeout(300);
  await p.evaluate(() =>
    [...document.querySelectorAll("[role=menu] button, [role=menuitem]")]
      .find((x) => x.textContent.includes("ปิดหนัง"))
      ?.click(),
  );
  await p.waitForTimeout(600);
  const end = await p.evaluate(() => {
    const s = document.querySelector(".side")?.getBoundingClientRect();
    return {
      movie: window.__watch().movie,
      full: document.documentElement.hasAttribute("data-full"),
      menu: !!s && s.width > 40 && s.height > 300,
      title: !!document.querySelector(".titlebar")?.getBoundingClientRect().height,
    };
  });
  check(
    `702 ปิดหนังตอนเต็มจอ กลับหน้าปกติมีเมนูซ้ายกับแถบชื่อ ${at}`,
    end.movie === null && !end.full && end.menu && end.title,
    end,
  );
  check(`ไม่มีข้อผิดพลาดของหน้า ${at}`, errs.length === 0, errs);
  await p.close();
}
await b.close();
vite?.kill();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
