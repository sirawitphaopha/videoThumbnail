// นักแสดงคนเดียวหลายชื่อ (BUGS ข้อ 395 · 433.2 · ตัวรวมชื่อ src/lib/actressAlias.ts · เขียน 12 ธ.ค. 2569)
// เปิดหน้าจอจริงในระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ด้วย Playwright ไม่ต้องเปิดโปรแกรม ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// ข้อมูลตัวอย่าง หนังผู้ใหญ่ 3 เรื่อง คนเดียวกันสามชื่อ
//   NHDTC-272  JavLibrary บอกชื่อ Kurimiya Futaba พร้อมชื่ออื่น Mochino Yogi กับ Shitara Yuuhi
//   OLD-001    ชื่อเก่า Mochino Yogi (เว็บไม่บอกชื่ออื่น)
//   NEW-002    ชื่อ Hanasaki Rin คนละคน ผูกด้วยมือในข้อตรวจท้าย
// นักแสดงที่ชอบกดไว้ทั้ง Kurimiya Futaba และ Mochino Yogi ต้องเหลือการ์ดเดียว
// node scripts/check-actress-alias.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
// แบ่งเป็นส่วนในโฟลเดอร์ check-actress-alias/ (BUGS ข้อ 936) part-1 · part-2
import { b, check, errs, p, results, vite } from "./check-actress-alias/part-1.mjs";
import "./check-actress-alias/part-2.mjs";

const pg = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  if (document.querySelector(".javact-back")) {
    document.querySelector(".javact-back").click();
    await w(800);
  }
  const cards = [...document.querySelectorAll(".javact-card")];
  const noPhoto = cards.filter((c) => !c.querySelector(".javact-photo img, img")).length;
  const btn = document.querySelector("[data-jav-act-fetch-all]")?.textContent ?? "";
  cards[0]?.click();
  await w(900);
  const back = document.querySelector(".javact-back");
  const tb = back?.closest(".topbar");
  const hb = back && [
    Math.round(back.getBoundingClientRect().top),
    Math.round(back.getBoundingClientRect().bottom),
    Math.round(tb.getBoundingClientRect().top),
    Math.round(tb.getBoundingClientRect().bottom),
  ];
  const th = document.querySelector("[data-jav-actress-detail] .javact-mthumb");
  const hasImg = !!th?.querySelector("img");
  th?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  await w(500);
  const pk = document.querySelector("[data-jav-cover-peek]");
  const r = pk?.getBoundingClientRect();
  const peek = pk ? { l: r.left, t: r.top, rr: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight } : null;
  th?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
  await w(300);
  return {
    cards: cards.length,
    noPhoto,
    btn,
    hb,
    hasImg,
    peek,
    gone: !document.querySelector("[data-jav-cover-peek]"),
  };
});
check("584.79 เลขบนปุ่มดึงรูปนักแสดงนับทุกคนที่ยังไม่มีรูป", pg.btn.includes(`(${pg.noPhoto})`) && pg.noPhoto > 0, pg);
check("584.84 ปุ่มกลับหน้านักแสดงทั้งหมดอยู่ในแถบบน ไม่ล้นขอบล่าง", !!pg.hb && pg.hb[1] <= pg.hb[3] && pg.hb[0] >= pg.hb[2], pg.hb);
check(
  "584.83 ชี้ปกเล็กในแผงนักแสดงแล้วปกเต็มลอยขึ้นในจอ เอาเมาส์ออกแล้วหาย",
  !pg.hasImg ||
    (!!pg.peek && pg.peek.l >= 0 && pg.peek.t >= 0 && pg.peek.rr <= pg.peek.vw && pg.peek.b <= pg.peek.vh && pg.gone),
  pg,
);

// การ์ดนักแสดงมีป้ายจำนวนเรื่อง แถบกรองมีอายุ ส่วนสูง คัพ แผงมีส่วนประวัติ ชื่อในแผงฟอนต์เดียวกับชื่อโปรแกรม ปุ่มใส่รูปเอง (BUGS ข้อ 584.95 584.106 584.94 584.101 584.90)
const nw = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  if (document.querySelector(".javact-back")) {
    document.querySelector(".javact-back").click();
    await w(700);
  }
  const cards = document.querySelectorAll(".javact-card").length;
  const counts = [...document.querySelectorAll("[data-jav-act-count]")].map((e) => e.textContent);
  const dd = [...document.querySelectorAll("[data-jav-act-bar] button.dd")].map(
    (b) => (b.getAttribute("aria-label") || "").split(/[ :]/)[0],
  );
  const btnTxt = [...document.querySelectorAll(".javact-acts .btn")].map((b) => b.textContent.trim());
  const facts = [...document.querySelectorAll("[data-jav-act-facts]")].map(
    (e) => e.scrollWidth <= e.clientWidth && e.textContent.trim() !== "",
  );
  document.querySelector(".javact-card")?.click();
  await w(900);
  const prof = document.querySelector("[data-jav-act-prof]")?.innerText ?? "";
  const a = document.querySelector("[data-jav-act-dname]"),
    b = document.querySelector(".brand .navtxt");
  const same =
    !!a &&
    !!b &&
    getComputedStyle(a).fontFamily.startsWith("Roboto") &&
    getComputedStyle(a).color === getComputedStyle(b).color;
  const panelBtns = [...document.querySelectorAll("[data-jav-actress-detail] button")].map((x) => x.textContent.trim());
  return { cards, counts, dd, btnTxt, facts, prof, same, panelBtns };
});
check(
  "584.95 การ์ดทุกใบมีป้ายจำนวนเรื่อง",
  nw.counts.length === nw.cards && nw.counts.every((c) => /^\d+ เรื่อง$/.test(c)),
  nw.counts,
);
check(
  "584.106 แถบกรองมีช่องอายุ ส่วนสูง คัพ",
  ["กรองอายุ", "กรองส่วนสูง", "กรองคัพ"].every((x) => nw.dd.includes(x)),
  nw.dd,
);
check(
  "917 การ์ดไม่มีปุ่มดูหนังกับใส่รูปเอง มีแถวอายุ สัดส่วน คัพ ส่วนสูงแถวเดียว ไม่ล้น",
  nw.btnTxt.length === 0 && nw.facts.length === nw.cards && nw.facts.every((x) => x),
  [nw.btnTxt, nw.facts],
);
check(
  "584.94 แผงนักแสดงมีส่วนประวัติ ยังไม่ได้ดึงบอกให้กดดึง",
  nw.prof.startsWith("ประวัติ") && nw.prof.includes("ดึงประวัติ"),
  nw.prof,
);
check("910 ชื่อในแผงนักแสดงเป็น Roboto สีเดียวกับชื่อโปรแกรมในเมนู", nw.same, nw.same);
check(
  "584.90 584.91 แผงไม่มีปุ่ม เปลี่ยนรูป",
  !nw.panelBtns.some((x) => x.includes("เปลี่ยนรูป")) && nw.panelBtns.includes("ใส่รูปเอง"),
  nw.panelBtns,
);

// คนละคนที่ชื่อโรมันตรงกัน คันจิกับเลข DMM ต่างกัน ต้องได้การ์ดคนละใบ เดิมหน้านี้รวมด้วยชื่อโรมันตรง ๆ คนที่สองหายทั้งใบ (BUGS ข้อ 953.6)
const twin = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector(".javact-back")?.click();
  const one = (kanji, dmmId) => ({ name: kanji, romaji: "Natsume Iroha", kanji, aliases: [], dmmId });
  const m = window.__aliasMeta;
  m.av2.actresses.push(one("夏目彩春", 1021359));
  m.av3.actresses.push(one("夏目いろは", 1076931));
  // หลังแก้ไฟล์ vite แจกที่อยู่ใหม่ (?t=) ต้องหยิบชุดที่หน้าใช้อยู่ ไม่งั้นได้ตัวเก็บข้อมูลคนละชุด
  const src = performance.getEntriesByType("resource").find((r) => r.name.includes("/src/lib/javMeta.tsx")).name;
  await (await import(src)).reloadJavMeta();
  await w(900);
  return [...document.querySelectorAll(".javact-card .javact-name")]
    .map((e) => e.title)
    .filter((t) => t.startsWith("Natsume"));
});
check(
  "953.6 คนละคนที่ชื่อโรมันตรงกันมีการ์ดคนละใบ คนที่สองต่อคันจิท้ายชื่อ",
  twin.join() === "Natsume Iroha,Natsume Iroha (夏目いろは)",
  twin,
);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);

await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
