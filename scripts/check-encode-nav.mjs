// ตัวตรวจเมนูซ้ายหลังเพิ่มหน้า encode ฉาก และคลังภาพผู้ใหญ่ (BUGS ข้อ 1065 · แผน encode ชั้น 0.2)
// ระบบจำลอง theme-live-app.html ต้องมี vite พอร์ต 1420 · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-0.2
// ① สวิตช์ปกติ เมนูขึ้นเฉพาะหน้าที่พร้อม (lib/pageReady.ts) ② เปิดทุกหน้า เมนูครบ เรียงถูก กดถึงทุกปุ่มรวมตั้งค่า
// ③ ปุ่มไม่โดนบีบ ไม่ทับกัน ไม่ทับส่วนท้าย ชื่อไม่โดนตัด ทั้งกางและย่อ ④ เปิดหน้าที่ปุ่มอยู่นอกช่อง ปุ่มเลื่อนเข้ามาให้เห็น
import { mkdirSync, readFileSync } from "node:fs";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
const OUT = "test-media/ผลเทส/encode-คืนนี้/ภาพ-0.2";
mkdirSync(OUT, { recursive: true });

let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : "  · " + JSON.stringify(info)}`);
};

const OLD = [
  "shelf",
  "adult",
  "recent",
  "actresses",
  "dashboard",
  "watch",
  "framegrab",
  "gallery",
  "poster",
  "link",
  "av",
  "subtitle",
  "check",
  "graph",
  "bitrate",
  "mediainfo",
  "miguide",
  "settings",
];
const ALL = [
  "shelf",
  "adult",
  "recent",
  "actresses",
  "dashboard",
  "tagging",
  "poses",
  "watch",
  "scene",
  "framegrab",
  "gallery",
  "galleryadult",
  "poster",
  "link",
  "av",
  "subtitle",
  "encode",
  "encshelf",
  "encadult",
  "encguide",
  "check",
  "graph",
  "bitrate",
  "mediainfo",
  "miguide",
  "settings",
];
// หน้าที่เปิดสวิตช์แล้ว อ่านจากไฟล์จริง ชั้นถัดไปเปิดหน้าเพิ่มแล้วตัวตรวจนี้ไม่ต้องแก้
const src = readFileSync("src/lib/pageReady.ts", "utf8");
const ready = [...src.matchAll(/^ {2}(\w+): (true|false),/gm)].filter((m) => m[2] === "true").map((m) => m[1]);
const NOW = ALL.filter((x) => OLD.includes(x) || ready.includes(x));

const b = await chromium.launch();
const open = async (all) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  if (all) await p.addInitScript(() => (window.__allPages = true));
  await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
  await p.waitForSelector("[data-navlist] .nav");
  await p.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });
  await p.waitForTimeout(600);
  return p;
};
const ids = (p) => p.$$eval("[data-navlist] .nav", (a) => a.map((x) => x.dataset.nav));
const setMini = async (p, want) => {
  if ((await p.evaluate(() => !!document.querySelector(".side.mini-nav"))) !== want) {
    await p.click(".navtoggle");
    await p.waitForTimeout(450);
  }
};

// ---------- ① เมนูที่ขึ้นจริงตอนนี้
const plain = await open(false);
const shown = await ids(plain);
check("สวิตช์ปกติ เมนูมีเฉพาะหน้าเดิมกับหน้าที่พร้อมแล้ว เรียงตามเดิม", shown.join() === NOW.join(), { shown, NOW });
await plain.close();

// ---------- ② ถึง ④ เปิดทุกหน้า
const p = await open(true);
const every = await ids(p);
check("เปิดทุกหน้า เมนูครบ 26 ปุ่ม เรียงถูก", every.join() === ALL.join(), every);
const rowsOf = () =>
  p.evaluate(() => {
    const l = document.querySelector("[data-navlist]"),
      box = l.getBoundingClientRect(),
      foot = (document.querySelector(".side .foot") ?? document.querySelector(".navtoggle")).getBoundingClientRect(),
      tg = document.querySelector(".navtoggle").getBoundingClientRect(),
      mini = !!document.querySelector(".side.mini-nav");
    const rows = [...l.querySelectorAll(".nav")].map((n) => {
      const r = n.getBoundingClientRect(),
        t = n.querySelector(".navtxt"),
        c = n.querySelector(".count")?.getBoundingClientRect(),
        tr = document.createRange();
      tr.selectNodeContents(t);
      const w = tr.getBoundingClientRect();
      return {
        id: n.dataset.nav,
        sub: n.classList.contains("sub"),
        left: Math.round(r.left),
        top: r.top,
        bottom: r.bottom,
        h: Math.round(r.height * 10) / 10,
        cut: !mini && (w.right > r.right - 4 || (c && w.right > c.left)),
      };
    });
    return { rows, scroll: l.scrollHeight - l.clientHeight, listB: box.bottom, nextT: mini ? tg.top : foot.top };
  });
/** เลื่อนล้อถึงปุ่ม แล้วจิ้มกลางปุ่มดูว่าไม่มีอะไรทับ */
const reach = (id) =>
  p.evaluate((id) => {
    const l = document.querySelector("[data-navlist]"),
      n = l.querySelector(`[data-nav="${id}"]`);
    n.scrollIntoView({ block: "nearest" });
    const r = n.getBoundingClientRect(),
      box = l.getBoundingClientRect(),
      hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { full: r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5, hit: !!hit?.closest(`[data-nav="${id}"]`) };
  }, id);

/** ใส่เลข 941 กับ 1024 ให้คลังหนังผู้ใหญ่ ชื่อยาวสุดที่มีเลข แล้ววัดระยะ · คลังตัวอย่างมีแค่สิบกว่าเรื่อง
    ในโปรแกรมจริงแถบเลื่อนกินที่ ปุ่มเหลือกว้าง 169 จุด หน้าจำลองไม่มีแถบนั้น จึงตั้งความกว้างเอง */
const tightCounts = () =>
  p.evaluate(() => {
    const n = document.querySelector('[data-navlist] [data-nav="adult"]'),
      made = !n.querySelector(".count"),
      c = made ? n.appendChild(document.createElement("span")) : n.querySelector(".count"),
      [was, look] = [c.textContent, c.className],
      text = document.createRange();
    text.selectNodeContents(n.querySelector(".navtxt"));
    n.style.width = "169px";
    const gaps = [941, 1024].map((many) => {
      c.textContent = String(many);
      c.className = "count" + (many > 999 ? " long" : "");
      return [many, Math.round((c.getBoundingClientRect().left - text.getBoundingClientRect().right) * 10) / 10];
    });
    n.style.width = "";
    if (made) c.remove();
    else [c.textContent, c.className] = [was, look];
    return gaps.filter(([, gap]) => gap < 3);
  });

for (const [w, h] of [
  [1024, 640],
  [1280, 800],
  [2560, 1392],
]) {
  await p.setViewportSize({ width: w, height: h });
  for (const mini of [false, true]) {
    await setMini(p, mini);
    const tag = `${w} × ${h} ${mini ? "ย่อเมนู" : "กางเมนู"}`,
      m = await rowsOf(),
      gaps = m.rows.slice(1).filter((r, i) => r.top < m.rows[i].bottom - 0.5);
    check(`${tag} ปุ่มไม่ทับกัน`, gaps.length === 0, gaps);
    check(`${tag} รายการไม่ทับส่วนท้าย`, m.listB <= m.nextT + 1, { listB: m.listB, nextT: m.nextT });
    const low = m.rows.filter((r) => r.h < (r.sub && !mini ? 30 : 32));
    check(`${tag} ปุ่มไม่โดนบีบ เมนูหลักสูงอย่างน้อย 32 เมนูย่อย 30`, low.length === 0, low);
    if (!mini) {
      check(
        `${tag} ชื่อเมนูไม่โดนตัดและไม่ชนเลขนับ`,
        !m.rows.some((r) => r.cut),
        m.rows.filter((r) => r.cut),
      );
      const main = m.rows.find((r) => !r.sub).left,
        flat = m.rows.filter((r) => r.sub && r.left < main + 20);
      check(`${tag} เมนูย่อยเยื้องเข้าใต้เมนูแม่`, flat.length === 0, flat);
    }
    const bad = [];
    for (const id of ALL) {
      const r = await reach(id);
      if (!r.full || !r.hit) bad.push({ id, ...r });
    }
    check(`${tag} เลื่อนแล้วกดถึงครบทุกปุ่มรวมตั้งค่า`, bad.length === 0, bad);
    if (h > 1300) check(`${tag} จอสูง เห็นครบทุกปุ่มไม่ต้องเลื่อน`, m.scroll <= 0, m.scroll);
    await p.$eval("[data-navlist]", (e) => (e.scrollTop = 0));
    if (!mini) {
      const near = await tightCounts();
      check(`${tag} เลขสามและสี่หลักห่างชื่อเมนูอย่างน้อย 3 จุด`, near.length === 0, near);
    }
    await p.screenshot({
      path: `${OUT}/${w}x${h}-${mini ? "ย่อ" : "กาง"}.png`,
      clip: { x: 0, y: 0, width: 420, height: h },
    });
  }
}

// ---------- กดทุกหน้าใหม่ หน้าของมันเปิด หน้าอื่นซ่อน
await p.setViewportSize({ width: 1280, height: 800 });
await setMini(p, false);
for (const id of ALL.filter((x) => !OLD.includes(x))) {
  await p.click(`[data-nav="${id}"]`);
  await p.waitForTimeout(250);
  const s = await p.evaluate(() => ({
    open: [...document.querySelectorAll("[data-pageslot]")]
      .filter((e) => e.style.display !== "none")
      .map((e) => e.dataset.pageslot),
    on: document.querySelector(".nav.on")?.dataset.nav,
  }));
  check(`กดเมนู ${id} แล้วเปิดหน้านั้นหน้าเดียว`, s.open.join() === id && s.on === id, s);
}
// ปุ่มของหน้าที่เปิดอยู่นอกช่อง ต้องเลื่อนเข้ามาเอง ทั้งลงและขึ้น
const seen = (id) =>
  p.evaluate((id) => {
    const b = document.querySelector("[data-navlist]").getBoundingClientRect(),
      r = document.querySelector(`[data-nav="${id}"]`).getBoundingClientRect();
    return r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5;
  }, id);
// แถบเลื่อนของระบบกินที่สิบจุดและเป็นสีเทา ไม่เข้ากับทั้งโปรแกรมที่ใช้แถบลอย (BUGS ข้อ 1128) · เบราว์เซอร์ทดสอบซ่อนแถบให้เอง จึงดูจากค่าที่ตั้ง
check(
  "รายการเมนูไม่ใช้แถบเลื่อนของระบบ",
  (await p.evaluate(() => getComputedStyle(document.querySelector("[data-navlist]")).scrollbarWidth)) === "none",
);
for (const [id, from] of [
  ["settings", 0],
  ["shelf", 9999],
]) {
  // กดปุ่มด้วยคำสั่ง ไม่ผ่านเมาส์ เหมือนหน้าอื่นพามา ตัวรายการจึงไม่เลื่อนตามเมาส์
  await p.evaluate(
    ([id, from]) => {
      document.querySelector("[data-navlist]").scrollTop = from;
      document.querySelector(`[data-nav="${id}"]`).click();
    },
    [id, from],
  );
  await p.waitForTimeout(250);
  check(`เปิดหน้า ${id} ตอนปุ่มอยู่นอกช่อง ปุ่มเลื่อนเข้ามาให้เห็นทั้งปุ่ม`, await seen(id));
}
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ภาพ ${OUT}`);
process.exit(fail ? 1 : 0);
