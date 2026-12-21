// ตัวตรวจหน้าอธิบายชื่อ Medikammer ในหน้าตั้งค่า กับชื่อใหม่บนแถบชื่อและเมนูซ้าย (BUGS ข้อ 297 298)
// ใช้ระบบจำลองหน้าโปรแกรมบนเว็บ (theme-live-app.html) ผ่าน Playwright ไม่มีหน้าต่าง ไม่ขึ้นจอ รันได้ทุกเวลา
// node scripts/check-name-page.mjs · ต้องมี vite ที่พอร์ต 1420 หรือให้สคริปต์เปิดเอง
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = createRequire(import.meta.url)("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", "1420"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const results = [];
const check = (name, ok, info = "") => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${info ? " · " + info : ""}`);
};
const browser = await chromium.launch();
try {
  for (const [w, h] of [
    [1280, 800],
    [1920, 1032],
  ]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: h }, locale: "th-TH" })).newPage();
    await p.goto(URL);
    await p.waitForSelector("[data-navbar]");
    await p.evaluate(() => document.fonts.ready);
    const brand = await p.evaluate(() => ({
      nav: document.querySelector(".brand .navtxt")?.textContent,
      ttl: document.querySelector(".ttl-text")?.firstChild?.textContent,
    }));
    check(
      `${w}x${h} ชื่อบนเมนูซ้ายกับแถบชื่อเป็น Medikammer`,
      brand.nav === "Medikammer" && brand.ttl === "Medikammer",
      JSON.stringify(brand),
    );
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        ?.click(),
    );
    await p.waitForSelector("[data-setnav=name]", { state: "attached" });
    const navLabel = await p.textContent("[data-setnav=name]");
    check(`${w}x${h} หัวข้อชื่อ Medikammer อยู่ในเมนูหัวข้อ`, (navLabel ?? "").includes("ชื่อ Medikammer"), navLabel ?? "");
    await p.evaluate(() => document.querySelector("[data-setnav=name]")?.click());
    await p.waitForSelector("[data-setcard=name]:not([hidden])", { state: "attached" });
    const r = await p.evaluate(() => {
      const card = document.querySelector("[data-setcard=name]");
      const txt = card?.innerText ?? "";
      const over = [...card.querySelectorAll("*")].filter(
        (e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible",
      ).length;
      const cb = card.getBoundingClientRect();
      const out = [...card.querySelectorAll(".nm-part,.nm-hero")].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.right > cb.right + 1 || b.left < cb.left - 1;
      }).length;
      // คำว่าชั้นหนังต้องอยู่บรรทัดเดียว ทุกที่ที่ผูกไว้ (Range วัดว่ามีกรอบบรรทัดเดียว)
      let split = 0;
      const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const s = n.textContent ?? "";
        for (const word of ["ชั้น⁠หนัง", "จุด⁠สุด⁠ยอด"])
          for (let i = s.indexOf(word); i >= 0; i = s.indexOf(word, i + 1)) {
            const rg = document.createRange();
            rg.setStart(n, i);
            rg.setEnd(n, i + word.length);
            const tops = new Set([...rg.getClientRects()].map((x) => Math.round(x.top)));
            if (tops.size > 1) split++;
          }
      }
      return {
        hero: card.querySelector(".nm-word")?.textContent,
        say: card.querySelector("[data-name-say]")?.textContent,
        parts: card.querySelectorAll("[data-name-part]").length,
        eggs: [...card.querySelectorAll("[data-name-egg]")].map((e) => e.getAttribute("data-name-egg")),
        dot: txt.includes("·"),
        over,
        out,
        split,
        bound: (card.innerHTML.match(/ชั้น⁠หนัง|จุด⁠สุด⁠ยอด/g) ?? []).length,
        // เรื่องเพศคืนครบตามข้อ 300.1 Kama แคม หนังผู้ใหญ่
        sex: ["Kama Sutra", "กาม", "แคม", "cumming", "หนังผู้ใหญ่"].filter((w) => !txt.includes(w)),
        medikament: txt.includes("Medikament"),
        ask: !!card.querySelector("[data-name-ask]"),
        // ข้อความในการ์ดไม่กระจายเต็มบรรทัด (คำอังกฤษยาวทำช่องไฟไทยยืด เจอ 7 ธ.ค. 2569)
        // การ์ดความหมายกับอีสเตอร์เอ้กกว้างเท่ากันสองคอลัมน์ (BUGS ข้อ 300.1)
        widths: [
          ...new Set(
            [...card.querySelectorAll(".nm-part")]
              .filter((e) => getComputedStyle(e).gridColumnStart !== "1" || getComputedStyle(e).gridColumnEnd !== "-1")
              .map((e) => Math.round(e.getBoundingClientRect().width)),
          ),
        ],
        lastFull: (() => {
          const e = [...card.querySelectorAll(".nm-eggs")].at(-1)?.querySelector(".nm-part:last-child"),
            g = e?.parentElement?.getBoundingClientRect(),
            b = e?.getBoundingClientRect();
          return !!(g && b) && Math.abs(b.width - g.width) < 2;
        })(),
        cols: new Set([...card.querySelectorAll(".nm-part")].map((e) => Math.round(e.getBoundingClientRect().left)))
          .size,
        justify: [...card.querySelectorAll(".nm-text")].filter((e) => getComputedStyle(e).textAlign === "justify")
          .length,
      };
    });
    check(
      `${w}x${h} หัวหน้าชื่อกับเสียงอ่าน`,
      r.hero === "Medikammer" && (r.say ?? "").includes("มิดิคัมเมอร์"),
      `${r.hero} ${r.say}`,
    );
    check(
      `${w}x${h} ความหมายสองส่วน อีสเตอร์เอ้กห้าข้อ`,
      r.parts === 2 && r.eggs.join(",") === "ห้องยา,Kama,แคม,Cumming,จุดเริ่มต้น",
      `${r.parts} ${r.eggs}`,
    );
    check(`${w}x${h} อีสเตอร์เอ้กห้องยาอยู่ คำถามหัวใจอยู่`, r.medikament && r.ask);
    check(
      `${w}x${h} อีสเตอร์เอ้กเรื่องเพศครบ Kama แคม Cumming หนังผู้ใหญ่`,
      r.sex.length === 0,
      r.sex.length ? "ขาด " + r.sex.join(",") : "",
    );
    check(`${w}x${h} ไม่มีจุดกลาง · ในข้อความ`, !r.dot);
    check(`${w}x${h} ไม่มีของล้นกรอบ การ์ดอยู่ในกรอบ`, r.over === 0 && r.out === 0, `ล้น ${r.over} นอกกรอบ ${r.out}`);
    check(
      `${w}x${h} คำว่าชั้นหนังสองที่กับจุดสุดยอดผูกไว้ ไม่ถูกตัดคนละบรรทัด`,
      r.bound === 3 && r.split === 0,
      `ผูก ${r.bound} ตัด ${r.split}`,
    );
    check(
      `${w}x${h} การ์ดกว้างเท่ากัน สองคอลัมน์ การ์ดเดี่ยวท้ายยืดเต็มแถว`,
      r.widths.length === 1 && r.cols === 2 && r.lastFull,
      `ความกว้าง ${r.widths} คอลัมน์ ${r.cols}`,
    );
    check(`${w}x${h} ข้อความในการ์ดไม่กระจายเต็มบรรทัด`, r.justify === 0, `กระจาย ${r.justify}`);
    // ฟอนต์ชื่อโปรแกรม Fraunces ตั้งต้น สลับ Gloock กับ DM Serif Display ได้ในหัวข้อโทนสี (BUGS ข้อ 301)
    const fam = () =>
      p.evaluate(() => ({
        nav: getComputedStyle(document.querySelector(".brand .navtxt")).fontFamily,
        ttl: getComputedStyle(document.querySelector(".titlebar .ttl-text")).fontFamily,
        ver: getComputedStyle(document.querySelector(".titlebar .ttl-ver")).fontFamily,
        word: getComputedStyle(document.querySelector(".nm-word")).fontFamily,
      }));
    const f0 = await fam();
    check(
      `${w}x${h} ชื่อโปรแกรมใช้ Fraunces ตั้งต้น เลขรุ่นใช้ฟอนต์ปกติ`,
      [f0.nav, f0.ttl, f0.word].every((x) => x.includes("Fraunces")) && !f0.ver.includes("Fraunces"),
      JSON.stringify(f0),
    );
    const loaded = await p.evaluate(async () => {
      await document.fonts.load('600 20px "Fraunces Variable"', "Medikammer");
      await document.fonts.load("20px Gloock", "Medikammer");
      await document.fonts.load('20px "DM Serif Display"', "Medikammer");
      return ['"Fraunces Variable"', "Gloock", '"DM Serif Display"'].filter(
        (x) => !document.fonts.check("20px " + x, "Medikammer"),
      );
    });
    check(`${w}x${h} ฟอนต์ชื่อทั้งสามตัวโหลดจากในโปรแกรม`, loaded.length === 0, loaded.join(","));
    await p.evaluate(() => document.querySelector("[data-setnav=tone]")?.click());
    await p.waitForSelector("[data-namefont-pick=gloock]", { state: "attached" });
    const picks = await p.evaluate(() =>
      [...document.querySelectorAll("[data-namefont-pick]")]
        .map((e) => e.getAttribute("data-namefont-pick") + (e.getAttribute("aria-checked") === "true" ? "*" : ""))
        .join(","),
    );
    check(`${w}x${h} ตัวเลือกฟอนต์ห้าแบบ Fraunces ถูกเลือกไว้`, picks === "fraunces*,gloock,dmserif,roboto,sarabun", picks);
    for (const [id, name] of [
      ["gloock", "Gloock"],
      ["dmserif", "DM Serif Display"],
      ["roboto", "Roboto"],
      ["sarabun", "Sarabun"],
    ]) {
      await p.evaluate((i) => document.querySelector(`[data-namefont-pick=${i}]`)?.click(), id);
      const fx = await fam();
      const saved = await p.evaluate(() => localStorage.getItem("ms.nameFont"));
      check(
        `${w}x${h} เลือก ${name} แล้วชื่อเปลี่ยนทันทีและจำไว้`,
        fx.nav.includes(name) && fx.ttl.includes(name) && saved === id,
        `${fx.nav} จำ ${saved}`,
      );
    }
    // ปุ่มละฟอนต์ใต้ชื่อ กว้างเท่ากัน ตัวอักษรอยู่กึ่งกลางปุ่ม คืนตั้งต้นได้ (BUGS ข้อ 862)
    await p.evaluate(() => document.querySelector("[data-setnav=name]")?.click());
    const fb = await p.evaluate(() => {
      const all = [...document.querySelectorAll("[data-name-fonts] .btn")],
        word = document.querySelector(".nm-word").getBoundingClientRect();
      const mid = [...document.querySelectorAll("[data-name-font] > span")].map((s) => {
        const a = s.getBoundingClientRect(),
          b = s.parentElement.getBoundingClientRect();
        return Math.abs(a.top - b.top - (b.bottom - a.bottom));
      });
      return {
        n: all.length,
        w: [...new Set(all.map((b) => b.offsetWidth))],
        under: all.every((b) => b.getBoundingClientRect().top >= word.bottom),
        cut: all.some((b) => b.scrollWidth > b.clientWidth),
        mid: Math.max(...mid),
      };
    });
    check(
      `${w}x${h} ปุ่มละฟอนต์อยู่ใต้ชื่อ หกปุ่มกว้างเท่ากัน ตัวอักษรกึ่งกลาง`,
      fb.n === 6 && fb.w.length === 1 && fb.under && !fb.cut && fb.mid <= 1,
      JSON.stringify(fb),
    );
    await p.evaluate(() => document.querySelector("[data-name-font=gloock]")?.click());
    const g1 = (await fam()).word;
    await p.evaluate(() => document.querySelector("[data-name-font-reset]")?.click());
    check(
      `${w}x${h} กดปุ่มใต้ชื่อแล้วฟอนต์เปลี่ยน กดคืนแล้วกลับเป็นตั้งต้น`,
      g1.includes("Gloock") && (await fam()).word.includes("Fraunces"),
      g1,
    );
    await p.evaluate(() => document.querySelector("[data-setnav=tone]")?.click());
    if (w === 1280)
      await (await p.$("[data-namefont]"))?.screenshot({ path: "docs/report-2026-12-07/ฟอนต์ชื่อ-ตัวเลือก.png" });
    await p.evaluate(() => document.querySelector("[data-namefont-pick=fraunces]")?.click());
    // ฟอนต์ชื่อสามตัวอยู่ในหน้าขอบคุณ ไอคอนตัว M ใช้ฟอนต์นั้นจริง (BUGS ข้อ 302)
    await p.evaluate(() => document.querySelector("[data-setnav=thanks]")?.click());
    const th = await p.evaluate(() =>
      ["Fraunces", "Gloock", "DM Serif Display", "Roboto"].map((n) => {
        const r = [...document.querySelectorAll("[data-thanks-row]")].find(
          (e) => e.querySelector(".thankname b")?.textContent === "ฟอนต์ " + n,
        );
        if (!r) return false;
        const wEl = r.querySelector(".thankwhat");
        const rg = document.createRange();
        rg.selectNodeContents(wEl);
        const lh = parseFloat(getComputedStyle(wEl).lineHeight) || 18;
        const tops = [...rg.getClientRects()]
          .filter((x) => x.width > 0)
          .map((x) => x.top + x.height / 2)
          .sort((x, y) => x - y);
        let lines = 0,
          last = -1e9;
        for (const y of tops) {
          if (y - last > lh / 2) {
            lines++;
            last = y;
          }
        }
        window.__thLines = (window.__thLines || []).concat(n + "=" + lines);
        return getComputedStyle(r.querySelector(".thankicon b")).fontFamily.includes(n) && lines <= 2;
      }),
    );
    check(
      `${w}x${h} หน้าขอบคุณมีฟอนต์ Fraunces Gloock DM Serif Display Roboto ไอคอนใช้ฟอนต์นั้น คำอธิบายไม่เกินสองบรรทัด`,
      th.every(Boolean),
      th.join(",") +
        " " +
        (await p.evaluate(() => {
          const x = window.__thLines;
          window.__thLines = [];
          return (x || []).join(" ");
        })),
    );
    // สวิตช์เฝ้าโฟลเดอร์หนัง ใต้แถวอ่านโฟลเดอร์ใหม่ ตั้งต้นเปิด คำอธิบายไม่เกินสองบรรทัด สวิตช์อยู่ในแถว กดแล้วปิด (BUGS ข้อ 312.1)
    await p.evaluate(() => document.querySelector("[data-setnav=folders]")?.click());
    const wr = async () =>
      p.evaluate(() => {
        const r = document.querySelector("[data-files-row=watch]");
        if (!r) return null;
        const prev = r.previousElementSibling?.querySelector(".lbl")?.firstChild?.textContent?.trim() ?? "";
        const sm = r.querySelector(".small");
        const lh = parseFloat(getComputedStyle(sm).lineHeight) || 18;
        const sw = r.querySelector("[role=switch]");
        const a = r.getBoundingClientRect(),
          b = sw.getBoundingClientRect();
        return {
          prev,
          label: r.querySelector(".lbl").firstChild.textContent.trim(),
          desc: sm.textContent.replace(/[\u200b\u2060]/g, ""),
          lines: Math.round(sm.getBoundingClientRect().height / lh),
          on: sw.getAttribute("aria-checked"),
          inside: b.right <= a.right + 0.5 && b.left >= a.left && b.top >= a.top && b.bottom <= a.bottom + 0.5,
        };
      });
    const w0 = await wr();
    check(
      `${w}x${h} แถวเฝ้าโฟลเดอร์หนังอยู่ใต้แถวอ่านโฟลเดอร์ใหม่ สวิตช์ตั้งต้นเปิด คำอธิบายบอก crate notify (ห้องสมุด Rust) ไม่เกินสองบรรทัด`,
      w0 &&
        w0.prev === "อ่านโฟลเดอร์ใหม่ทุกครั้งที่เปิดโปรแกรม" &&
        w0.label === "เฝ้าโฟลเดอร์หนัง" &&
        w0.on === "true" &&
        w0.inside &&
        w0.lines <= 2 &&
        w0.desc.includes("crate notify (ห้องสมุด Rust)") &&
        w0.desc.includes("รอให้เสร็จก่อน"),
      JSON.stringify(w0),
    );
    if (w === 1280)
      await (
        await p.$("[data-files-row=watch]")
      )?.screenshot({ path: "docs/report-2026-12-08/15-ตั้งค่า-เฝ้าโฟลเดอร์.png" });
    await p.click("[data-files-row=watch] [role=switch]");
    await p.waitForTimeout(250);
    check(`${w}x${h} กดสวิตช์เฝ้าโฟลเดอร์แล้วปิด`, (await wr())?.on === "false");
    await p.click("[data-files-row=watch] [role=switch]");
    await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector("[data-setnav=thanks]")?.click());
    // หน้าตั้งค่าเรียกห้องสมุด Rust ว่า crate (ห้องสมุด Rust) ชื่ออังกฤษก่อนแล้ววงเล็บไทย (BUGS ข้อ 311.1)
    const cr = await p.evaluate(() => {
      const rows = [...document.querySelectorAll("[data-thanks-row]")];
      const r = rows.find((e) => e.querySelector(".thankname b")?.textContent === "crate อื่น ๆ");
      const onnx = rows.find((e) => e.querySelector(".thankname b")?.textContent === "ONNX Runtime");
      if (!r) return null;
      const b = r.querySelector(".thankname b");
      const lh = parseFloat(getComputedStyle(b).lineHeight) || 20;
      return {
        lines: Math.round(b.getBoundingClientRect().height / lh),
        sub: r.querySelector("[data-thanksub]")?.textContent ?? "",
        onnx: onnx?.querySelector(".thankwhat")?.textContent ?? "",
        old:
          document.body.innerText.includes("ห้องสมุด Rust อื่น") &&
          !document.body.innerText.includes("crate (ห้องสมุด Rust) อื่น"),
      };
    });
    check(
      `${w}x${h} การ์ด crate อื่น ๆ ชื่อบรรทัดเดียว ใต้ชื่อเขียน (ห้องสมุด Rust) การ์ด ONNX เขียน crate ort (ห้องสมุด Rust)`,
      cr && cr.lines === 1 && cr.sub === "(ห้องสมุด Rust)" && cr.onnx.includes("crate ort (ห้องสมุด Rust)") && !cr.old,
      JSON.stringify(cr),
    );
    if (w === 1280)
      await (
        await p.$("[data-thanks-row]:has([data-thanks-file])")
      )?.screenshot({ path: "docs/report-2026-12-08/14-ขอบคุณ-crate.png" });
    await p.evaluate(() => document.querySelector("[data-setnav=tone]")?.click());
    check(`${w}x${h} กลับเป็น Fraunces ได้`, (await fam()).nav.includes("Fraunces"));
  }
} finally {
  await browser.close();
  vite?.kill();
}
const pass = results.filter(Boolean).length;
console.log(`ผ่าน ${pass} จาก ${results.length}`);
process.exit(pass === results.length ? 0 : 1);
