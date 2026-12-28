// แท็บโค้ดของกล่องรายละเอียดไฟล์ กดทุกปุ่ม ค้นหา เล่น และไฟล์ที่ยาวที่สุด · ส่วนหนึ่งของ check-file-tree.mjs (BUGS ข้อ 1225.7)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bundled, listed } from "../lib/code-bundle.mjs";
import { nowAt, openCard, PADDLE, tabTo } from "./card.mjs";

const lines = (p) => p.locator(".fc-line[data-line]");
const tool = (p, id) => p.click(`[data-fc-tool=${id}]`);
/** 402 → 373 บรรทัด ลด 7% เหลือเลขที่เห็นอยู่ */
const seen = async (p) =>
  Number(/([\d,]+) บรรทัด/.exec(await p.locator("[data-fc-packed]").innerText())[1].replace(/,/g, ""));
/** บรรทัดที่เจออยู่ในช่องที่เห็นไหม */
const hitShown = (p) =>
  p.evaluate(() => {
    const h = document.querySelector(".fc-line.hit")?.getBoundingClientRect(),
      b = document.querySelector(".fc-codescroll").getBoundingClientRect();
    return !!h && h.top >= b.top && h.bottom <= b.bottom;
  });

/** รอจนช่องโค้ดหยุดเลื่อนและมีบรรทัดวาดแล้ว ไม่เกินห้าวินาที (BUGS ข้อ 1298.1) */
const settled = async (p) => {
  const at = () =>
    p.evaluate(() => {
      const e = document.querySelector(".fc-codescroll"),
        b = e.getBoundingClientRect();
      return [
        Math.round(e.scrollTop),
        document.elementsFromPoint(b.left + 60, b.top + b.height / 2).some((x) => x.closest?.(".fc-line")),
      ];
    });
  await p.waitForTimeout(350);
  let was = await at();
  for (let i = 0; i < 30; i++) {
    await p.waitForTimeout(150);
    const now = await at();
    if (now[1] && now[0] === was[0]) return;
    was = now;
  }
};

async function buttons({ ROOT, open, check, shot }) {
  const p = await open(2560, 1392),
    src = readFileSync(join(ROOT, PADDLE), "utf8").replace(/\r\n/g, "\n"),
    total = src.replace(/\n$/, "").split("\n").length;
  const asked = [];
  p.on("request", (r) => asked.push(r.url()));
  await openCard(p, PADDLE);
  await tabTo(p, "โค้ด");
  await p.waitForSelector(`[data-fc-code='${PADDLE}']`);
  await p.waitForTimeout(300);
  check("จำนวนบรรทัดตรงกับไฟล์จริง", (await seen(p)) === total, [await seen(p), total]);
  check(
    "ขอโค้ดด้วยชื่อที่ลงท้าย .txt โปรแกรมช่วยโหลดไม่เด้ง",
    asked.some((u) => u.endsWith("paddle_dl.rs.txt")),
  );
  const was = await seen(p);
  await tool(p, "pack");
  const packed = await seen(p);
  await tool(p, "code");
  const both = await seen(p);
  await shot(p, "code-packed");
  await tool(p, "pack");
  const code = await seen(p);
  check("บีบอัดกับเฉพาะโค้ดลดบรรทัด กดคู่กันลดได้มากสุด", packed < was && code < was && both < Math.min(packed, code), [
    was,
    packed,
    code,
    both,
  ]);
  await tool(p, "note");
  const notes = await lines(p).allInnerTexts();
  check("เฉพาะความเห็นไม่มีโค้ดปน", notes.length > 3 && notes.every((x) => x.includes("//")), notes.length);
  await tool(p, "note");
  await tool(p, "fold");
  const short = await seen(p);
  await p.locator(".fc-folded").first().click();
  const one = await seen(p);
  await tool(p, "fold");
  check("พับเหลือบรรทัดแรกของก้อน กางทีละก้อนได้ กางหมดกลับมาครบ", short < one && one < was && (await seen(p)) === was, [
    short,
    one,
  ]);
  const size = () => p.evaluate(() => getComputedStyle(document.querySelector(".fc-lines")).fontSize);
  const small = await size();
  await tool(p, "bigger");
  const big = await size();
  await tool(p, "smaller");
  check("ใหญ่ขึ้นกับเล็กลงเปลี่ยนทีละขั้นและกลับมาเท่าเดิม", parseFloat(big) === parseFloat(small) + 1 && (await size()) === small);
  await p.click("[data-fc-copy]");
  await p.waitForTimeout(200);
  const clip = (await p.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  check("คัดลอกได้ทั้งไฟล์ตรงกับไฟล์จริง", clip.trimEnd() === src.trimEnd(), clip.length);
  await tool(p, "play");
  await p.waitForTimeout(500);
  await tool(p, "play");
  const half = await lines(p).count();
  await p.waitForTimeout(250);
  const held = await lines(p).count();
  await tool(p, "stop");
  await p.waitForTimeout(150);
  check("เล่นพิมพ์จากต้นไฟล์ พักแล้วนิ่ง หยุดแล้วเห็นครบ", half === held && half < 90 && (await lines(p).count()) >= 80, [
    half,
    held,
  ]);
  const bg = () => p.evaluate(() => getComputedStyle(document.querySelector(".fc-codebox")).backgroundColor);
  const plain = await bg();
  await p.click(".fc-themebox .dd");
  await p.waitForTimeout(150);
  await p.locator("[role=option]", { hasText: "Dracula" }).click();
  await p.waitForTimeout(150);
  check("เลือกธีมของโค้ดแล้วสีเปลี่ยน", (await bg()) !== plain, plain);
  await shot(p, "code-dracula");
  // ขยายเต็มหน้าต่าง Esc ครั้งแรกย่อกลับ ครั้งที่สองปิดกล่อง
  const w = () => p.evaluate(() => document.querySelector(".dlg:has([data-fcard])")?.offsetWidth ?? 0);
  const norm = await w();
  await p.click("[data-fc-full]");
  await p.waitForTimeout(200);
  const full = await w();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  const again = await w();
  check("ขยายแล้วเต็มหน้าต่าง Esc ย่อกลับก่อน ยังไม่ปิดกล่อง", full > norm && again === norm, [norm, full, again]);
  await tool(p, "dice");
  await p.waitForTimeout(300);
  check("สุ่มไฟล์แล้วไปไฟล์โค้ดไฟล์อื่น ยังอยู่แท็บโค้ด", (await nowAt(p)) !== PADDLE && !!(await p.$(".fc-tab.code")));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  check("Esc อีกครั้งปิดกล่อง ผังยังอยู่", !(await p.$("[data-fcard]")) && !!(await p.$("[data-tree-view]")));
  await p.context().close();
}

/** ไฟล์ยาวสุด วาดเฉพาะใกล้จอ ค้นแล้วไปถึงท้ายไฟล์ แผนที่เลื่อนได้ ตัดบรรทัดแล้วยังไม่กระโดด */
async function longest({ ROOT, open, check, cards }) {
  const p = await open(1280, 800);
  const pool = cards.paths.flatMap((q, i) => {
    const c = cards.cards[i];
    return c.pack >= 0 && c.words && existsSync(join(ROOT, q))
      ? [[q, readFileSync(join(ROOT, q), "utf8").split("\n").length]]
      : [];
  });
  const [path, n] = pool.sort((a, b) => b[1] - a[1])[0];
  await openCard(p, path);
  const t0 = Date.now();
  await tabTo(p, "โค้ด");
  await p.waitForSelector(`[data-fc-code='${path}']`);
  const first = Date.now() - t0;
  // เปิดครั้งแรกรวมเวลาอ่านก้อนโค้ดจากเซิร์ฟเวอร์ทดสอบ วัดการวาดจากครั้งที่สอง
  await tabTo(p, "ภาพรวม");
  await p.waitForTimeout(200);
  const t1 = Date.now();
  await tabTo(p, "โค้ด");
  await p.waitForSelector(`[data-fc-code='${path}']`);
  const ms = Date.now() - t1;
  await p.waitForTimeout(400);
  const drawn = await lines(p).count();
  check(`ไฟล์ยาวสุด ${n} บรรทัด วาดเฉพาะใกล้จอ ไม่ค้าง`, drawn > 20 && drawn < 400 && ms < 3000 && first < 30000, [
    path,
    drawn,
    ms,
    first,
  ]);
  const width = () => p.evaluate(() => document.querySelector(".fc-codescroll").scrollWidth);
  await p.locator(".fc-find input").fill("e");
  await p.waitForTimeout(300);
  const w0 = await width();
  await tool(p, "prev"); // ถอยจากที่แรกคือที่สุดท้าย
  await p.waitForTimeout(400);
  const end = Number(await p.locator(".fc-line.hit").getAttribute("data-line"));
  check("ค้นแล้วถอยหนึ่งครั้ง ไปถึงที่เจอสุดท้ายของไฟล์ และเห็นบนจอ", end > n * 0.8 && (await hitShown(p)), [end, n]);
  check("ความกว้างของช่องไม่เปลี่ยนตามท่อนที่วาด", Math.abs((await width()) - w0) <= 2, [w0, await width()]);
  await tool(p, "next");
  await p.waitForTimeout(400);
  check("กดต่อวนกลับมาที่แรก", (await p.locator(".fc-where").innerText()).startsWith("1/") && (await hitShown(p)));
  await p.locator(".fc-find input").fill("zzไม่มีแน่");
  await p.waitForTimeout(200);
  check(
    "ค้นไม่เจอบอกว่าไม่เจอ ปุ่มไล่กดไม่ได้",
    (await p.locator(".fc-where").innerText()) === "ไม่เจอ" && (await p.locator("[data-fc-tool=next]").isDisabled()),
  );
  await p.locator(".fc-find input").fill("");
  // ล้างคำค้นแล้วทั้งไฟล์จัดใหม่ แผนที่วัดจากของเดิมได้ถ้ากดทันที รอให้จัดเสร็จเหมือนคนใช้
  await settled(p);
  const map = await p.locator("[data-fc-map]").boundingBox();
  await p.mouse.click(map.x + map.width / 2, map.y + map.height * 0.6);
  await settled(p);
  const blank = () =>
    p.evaluate(() => {
      const b = document.querySelector(".fc-codescroll").getBoundingClientRect();
      return document.elementsFromPoint(b.left + 60, b.top + b.height / 2).some((e) => e.closest?.(".fc-line"));
    });
  const top = () => p.evaluate(() => document.querySelector(".fc-codescroll").scrollTop);
  // เทียบเป็นสัดส่วนของไฟล์ ไฟล์สั้นลงแล้วเลขตายตัวใช้ไม่ได้
  const share = await p.evaluate(() => {
    const e = document.querySelector(".fc-codescroll");
    return e.scrollTop / (e.scrollHeight - e.clientHeight);
  });
  check("กดแผนที่ย่อแล้วโค้ดเลื่อนไป มีบรรทัดให้เห็น", share > 0.3 && (await blank()), [share, await top()]);
  const mapW = async () => (await p.locator("[data-fc-map]").boundingBox()).width,
    m0 = await mapW();
  await p.locator("[data-fc-mapedge]").focus();
  await p.keyboard.press("ArrowLeft");
  const m1 = await mapW();
  await p.click("[data-fc-mapreset]");
  check("ปรับความกว้างแผนที่ด้วยลูกศร แล้วคืนค่าเดิมได้", m1 > m0 && (await mapW()) === m0, [m0, m1]);
  await tool(p, "map");
  const hidden = !(await p.$("[data-fc-map]"));
  await tool(p, "map");
  check("ปิดแผนที่แล้วหาย เปิดแล้วกลับมา", hidden && !!(await p.$("[data-fc-map]")));
  await tool(p, "wrap");
  await p.waitForTimeout(300);
  const fits = await p.evaluate(() => {
    const e = document.querySelector(".fc-codescroll");
    return e.scrollWidth <= e.clientWidth + 1;
  });
  for (let i = 0; i < 5; i++) await p.mouse.wheel(0, 900);
  await p.waitForTimeout(300);
  check("ตัดบรรทัดแล้วไม่ต้องเลื่อนขวา เลื่อนต่อยังเห็นโค้ด", fits && (await blank()));
  await p.context().close();
}

/** เปิดกล่องแล้วดึงโค้ดมารอเอง สลับแท็บไปกลับไม่โหลดซ้ำ อยู่ที่เดิม (BUGS ข้อ 1300) */
async function kept({ open, check }) {
  const p = await open(1600, 900),
    long = "src/lib/langs.ts",
    asked = [];
  p.on("request", (r) => asked.push(decodeURIComponent(r.url())));
  await openCard(p, long);
  const early = await p
    .waitForSelector(`[data-fc-code='${long}'] .fc-line`, { state: "attached", timeout: 20000 })
    .catch(() => null);
  check("เปิดกล่องอยู่หน้าภาพรวม โค้ดวาดรอไว้แล้ว ไม่โผล่ให้เห็น", early && !(await early.isVisible()));
  // จดทุกครั้งที่โครงจางของการโหลดโผล่
  await p.evaluate(() => {
    window.__wait = 0;
    new MutationObserver(() => document.querySelector(".fc-load") && window.__wait++).observe(document.body, {
      childList: true,
      subtree: true,
    });
  });
  const reads = () => asked.filter((u) => u.includes("langs.ts.txt")).length,
    before = reads();
  await tabTo(p, "โค้ด");
  const top = () => p.evaluate(() => Math.round(document.querySelector(".fc-codescroll").scrollTop));
  await p.evaluate(() => document.querySelector(".fc-codescroll").scrollTo({ top: 9000 }));
  await settled(p);
  const at = await top();
  for (const t of ["ครอบครัว", "โค้ด", "ภาพรวม", "โค้ด"]) await tabTo(p, t);
  await settled(p);
  const waits = await p.evaluate(() => window.__wait),
    loads = reads() - before;
  check("สลับแท็บไปกลับสองรอบ ไม่ขึ้นโหลด ไม่ขอไฟล์ซ้ำ อยู่บรรทัดเดิม", !waits && loads === 0 && at > 8000 && (await top()) === at, [
    waits,
    loads,
    at,
    await top(),
  ]);
  await tabTo(p, "ภาพรวม");
  await p.click("[data-fc-next]");
  await p.waitForTimeout(300);
  await tabTo(p, "โค้ด");
  await p.waitForSelector(`[data-fc-code='${await nowAt(p)}']`, { timeout: 20000 });
  check("ไปไฟล์ถัดไปแล้วเปิดโค้ด เริ่มจากบรรทัดบนสุด", (await nowAt(p)) !== long && (await top()) === 0, await top());
  // ปิดตอนอยู่แท็บโค้ด เปิดไฟล์ใหม่ต้องเริ่มที่ภาพรวม (BUGS ข้อ 1302)
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  await openCard(p, "src/lib/popup.ts");
  const start = await p.locator(".fc-tab").getAttribute("data-fc-tab");
  check("ปิดกล่องตอนอยู่แท็บโค้ด เปิดไฟล์ใหม่เริ่มที่ภาพรวม", start === "home", start);
  await p.context().close();
}

/** จากแถบข้างในมีอะไร กับทางอ่านไฟล์ที่ต้องปิดไว้ */
async function doors({ open, check, ROOT, BASE }) {
  const p = await open(1280, 800);
  await openCard(p, PADDLE);
  await p.click("[data-fc-only=note]");
  await p.waitForSelector(`[data-fc-code='${PADDLE}']`);
  await p.waitForTimeout(200);
  check(
    "กดความเห็นในข้างในมีอะไร เปิดโค้ดที่กรองเฉพาะความเห็น",
    (await seen(p)) < 40 && (await p.locator("[data-fc-tool=note].on").count()) === 1,
  );
  await p.context().close();
  const at = new URL(BASE).origin,
    code = async (u) => (await fetch(`${at}/code/${u}`)).status;
  const got = await Promise.all(
    [
      "package.json.txt",
      "node_modules/vite/package.json.txt",
      "..%2F..%2FWindows%2Fwin.ini.txt",
      ".git/config.txt",
    ].map(code),
  );
  check("ทางอ่านโค้ดให้เฉพาะไฟล์ของโปรเจกต์ ขอไฟล์อื่นในเครื่องไม่ได้", String(got) === "200,404,404,404", got);
  const git = new Set(listed(ROOT)),
    give = bundled(ROOT);
  check(
    `โค้ดที่แนบไปกับโปรแกรม ${give.length} ไฟล์ อยู่ใน git ทุกไฟล์`,
    give.length > 3000 && give.every((f) => git.has(f)),
    give.filter((f) => !git.has(f)).slice(0, 3),
  );
}

export async function codeChecks(ctx) {
  await Promise.all([buttons(ctx), longest(ctx), doors(ctx), kept(ctx)]);
}
