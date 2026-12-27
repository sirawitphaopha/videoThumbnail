// part-1 · ส่วนหนึ่งของ check-jav-covers.mjs บรรทัด 1 ถึง 378 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อ 370 374 ตัวแกะรหัส · ข้อ 373.1 ตารางเลขค่าย · ข้อ 383 ตัวอย่าง 15 เรื่อง ปกเตรียมและจับคู่แล้ว · ข้อ 378 380 386 หน้าต่างดึงข้อมูล (ไม่กดดึง) · ข้อ 410 ปุ่มตั้งค่าปกเปิดการ์ดตรวจทานซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม · ข้อ 394.1 ชื่อค่ายสะอาด ไม่ระบุนักแสดง · ข้อ 399 399.1 จำนวน ค้นหา เรียง ในดรอปดาวน์กรอง
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { readdirSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const c = await connect();
const ev = (f) => c.evaluate(`(${f})()`);
const inv = async (cmd, args = {}) => {
  const r = await c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
  );
  if (r && "err" in r) throw new Error(r.err);
  return r?.ok;
};
let pass = 0,
  fail = 0;
const ok = (cond, name, detail = "") => {
  if (cond) {
    pass++;
    console.log("✅", name, detail);
  } else {
    fail++;
    console.log("❌", name, detail);
  }
};
const mark = (js) =>
  c.evaluate(
    `(() => { const el = (${js}); if (!el) return false; document.querySelectorAll("[data-try]").forEach((x) => x.removeAttribute("data-try")); el.setAttribute("data-try", "1"); el.scrollIntoView({ block: "center" }); return true; })()`,
  );
const clickOn = async (js) => {
  if (!(await mark(js))) return false;
  await c.click("[data-try]");
  await sleep(800);
  return true;
};
const nav = (t) =>
  clickOn(
    `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === ${JSON.stringify(t)})`,
  );
const esc = async () => {
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await sleep(500);
};

// ข้อ 370 374 ตัวแกะรหัส
const parse = async (f) => inv("jav_parse_code", { filename: f });
ok((await parse("ＳＳＩＳ－００１.mp4")).code === "SSIS-001", "374 ตัวอักษรเต็มความกว้าง");
ok((await parse("h_346rebd01086.mp4")).code === "REBD-1086", "374 รหัสภายใน h_346 ได้ REBD-1086 ไม่ใช่ 346REBD-01086");
ok((await parse("snos145pl.jpg")).code === "SNOS-145", "370 ชื่อรูปปก FANZA");
ok((await parse("118abf387pl.jpg")).code === "ABF-387", "370 เลขค่าย 118 ไม่เป็นรหัส MGS");
const uc = await parse("SSIS-001-UC.mp4");
ok(
  uc.tags?.includes("uncensored") && uc.tags?.includes("chinese-sub"),
  "374 ป้ายไม่เซ็นเซอร์กับซับจีน",
  JSON.stringify(uc.tags),
);
ok((await parse("SSIS-001-C.mp4")).cAmbiguous === true, "374 ตัวท้าย -C บอกว่ากำกวม");
ok((await parse("SSIS-001-CD2.mp4")).disc === 2, "374 เลขแผ่น CD2");

// ข้อ 373.1 ตารางเลขค่าย
const pre = await inv("jav_prefix_list");
ok(pre.length >= 25, "373.1 ตารางเลขค่ายอย่างน้อย 25 ค่าย", `${pre.length}`);
ok(
  pre.some((r) => r.label === "START" && r.prefix === "1") &&
    pre.some((r) => r.label === "REBD" && r.prefix === "h_346"),
  "373.1 START ใช้ 1 REBD ใช้ h_346",
);

// ข้อ 383 ตัวอย่าง 15 เรื่อง ปกเตรียมและจับคู่แล้ว
const covers = await inv("jav_cover_list");
ok(covers.length >= 15, "383 ปกตัวอย่างอย่างน้อย 15", `${covers.length}`);
ok(covers.filter((r) => r.linked).length >= 15, "369.7.1 ปกจับคู่แล้วอย่างน้อย 15");
ok(
  covers.filter((r) => r.digital && r.dvd).length >= 10,
  "374.1 มีปกสองแบบอย่างน้อย 10 เรื่อง",
  `${covers.filter((r) => r.digital && r.dvd).length}`,
);
const lib = await inv("get_library");
const linkedStore = lib.movies.filter((m) => m.linked?.some((l) => l.store === "link"));
ok(linkedStore.length >= 15, "370.11 จับคู่แบบไม่เขียนไฟล์ (store link)", `${linkedStore.length}`);
ok((await inv("jav_cache_info")).files >= 0, "370.12 ขนาดแคชอ่านได้");

// ข้อ 378 380 386 หน้าต่างดึงข้อมูล (ไม่กดดึง)
await nav("คลังหนังผู้ใหญ่");
await sleep(1200);
await clickOn(`[...document.querySelectorAll(".javbar button")].find((b) => b.textContent.includes("ดึงข้อมูลจากรหัส"))`);
await sleep(2000);
const dlg = await ev(() => ({
  rows: document.querySelectorAll("[role=dialog] tbody tr").length,
  titles: document.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]").length, // ชื่อเรื่องอยู่ในช่องข้อมูลแล้ว ไม่มีแถวที่สอง (BUGS ข้อ 580.7)
  srcUnder: [...document.querySelectorAll("[data-jav-source]")].every((p) =>
    p.closest("td")?.querySelector("button")?.textContent.includes("ดึงซ้ำ"),
  ),
  thumbs: document.querySelectorAll("[data-jav-cover] .jcov-tall").length,
  titleAlign: [...document.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]")].every(
    (td) => getComputedStyle(td).textAlign === "left",
  ),
}));
ok(dlg.titles >= 15, "378 580.7 ชื่อเรื่องญี่ปุ่นกับอังกฤษอยู่ในช่องข้อมูล", `${dlg.titles}`);
ok(dlg.titleAlign, "378 ชื่อเรื่องชิดซ้าย ไม่ยืดตัวอักษร");
ok(dlg.srcUnder, "380 ป้ายแหล่งข้อมูลอยู่ใต้ปุ่มดึงซ้ำ");
ok(dlg.thumbs >= 15, "386 เปิดหน้าต่างแล้วเห็นปกที่เตรียมไว้", `${dlg.thumbs}`);
// ข้อ 410 ปุ่มตั้งค่าปกเปิดการ์ดตรวจทานซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม
// แถวแรกเป็นเรื่องที่ยังไม่มีปกได้ ปุ่มของเรื่องนั้นกดไม่ได้ตามที่ตั้งใจ (BUGS ข้อ 1280)
await ev(() => document.querySelector("[data-jav-cover-set]:not([aria-disabled])")?.click());
await sleep(1200);
const sub = await ev(() => ({
  dialogs: document.querySelectorAll("[role=dialog]").length,
  card: !!document.querySelector("[role=dialog] [data-jcov]"),
}));
ok(sub.dialogs >= 2 && sub.card, "410 ตั้งค่าปกเปิดการ์ดตรวจทานซ้อน ไม่ไปหน้าโปสเตอร์", `${sub.dialogs} หน้าต่าง`);
await esc();
ok(
  await ev(
    () => document.querySelectorAll("[role=dialog]").length === 1 && !!document.querySelector("[data-jav-batch-wrap]"),
  ),
  "410 กด Esc ปิดการ์ด กลับมาหน้าต่างดึงข้อมูลที่เดิม",
);
await esc();

// ข้อ 394.1 ชื่อค่ายสะอาด ไม่ระบุนักแสดง · ข้อ 399 399.1 จำนวน ค้นหา เรียง ในดรอปดาวน์กรอง
const metas = await inv("jav_meta_list");
ok(
  !metas.some((m) => /[,、，]/.test(m.studio)),
  "394.1 ชื่อค่ายไม่มีจุลภาค (PRESTIGE,プレステージ เหลือ PRESTIGE)",
  metas
    .filter((m) => /[,、，]/.test(m.studio))
    .map((m) => m.studio)
    .join(" · "),
);
// ชั้นวาดเฉพาะแถวใกล้จอ และป้ายนี้อยู่ในแผงรายละเอียด จึงค้นทีละเรื่องแล้วเลือกดู (BUGS ข้อ 1280)
const noAct = metas
  .filter((m) => m.actresses.length === 0 && m.code && lib.movies.some((x) => x.id === m.movieId))
  .slice(0, 3);
const shelfSearch = (t) =>
  ev(
    new Function(
      `const i = document.querySelector(".sb-field input, input.sb-field"); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(t)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true;`,
    ),
  );
const told = [];
for (const m of noAct) {
  await shelfSearch(m.code);
  await sleep(900);
  await ev(() => document.querySelector(".book")?.click());
  await sleep(700);
  told.push(await ev(() => document.querySelectorAll("[data-jav-noact]").length));
}
await shelfSearch("");
await sleep(600);
ok(
  told.every((n) => n === 1),
  "394.1 เรื่องที่ไม่มีนักแสดง แผงรายละเอียดขึ้นว่า ไม่ระบุนักแสดง",
  `${told.filter((n) => n === 1).length} จาก ${noAct.length} เรื่อง`,
);
const barH = await ev(() => [
  ...new Set([...document.querySelectorAll(".javbar button")].map((b) => Math.round(b.getBoundingClientRect().height))),
]);
ok(barH.length === 1 && barH[0] === 32, "401 ปุ่มกับดรอปดาวน์ในแถบกรองสูง 32 เท่ากันทุกตัว", barH.join(" "));
const openDd = async (label) => {
  await clickOn(`document.querySelector('.javbar button[aria-label^="${label}"]')`);
  await sleep(500);
};
const ddRead = () =>
  ev(() => ({
    opts: [...document.querySelectorAll(".menu [role=option]")].map((o) =>
      o.querySelector(".note")
        ? `${o.firstElementChild?.textContent.trim()} (${o.querySelector(".note").textContent.trim()})`
        : o.textContent.trim(),
    ),
    noteRight: [...document.querySelectorAll(".menu [role=option]")].slice(1).every((o) => {
      const n = o.querySelector(".note");
      if (!n) return false;
      const r = o.getBoundingClientRect(),
        nr = n.getBoundingClientRect();
      return r.right - nr.right <= (o.querySelector("svg") ? 40 : 14);
    }),
    search: !!document.querySelector(".menu [data-ddsearch]"),
    sortBtns: document.querySelectorAll(".menu [data-ddsort]").length,
  }));
await openDd("กรองแท็ก");
let dd = await ddRead();
ok(dd.search, "399.1 ดรอปดาวน์แท็กมีช่องค้นหา");
ok(dd.sortBtns === 2, "399.1 มีปุ่มเรียงตามชื่อกับตามจำนวน", `${dd.sortBtns}`);
ok(
  dd.opts.slice(1).every((t) => /\(\d+\)$/.test(t)),
  "399 ทุกแท็กมีจำนวนเรื่องท้ายชื่อ",
  dd.opts.slice(1, 4).join(" · "),
);
ok(dd.noteRight, "399.2 จำนวนเรื่องชิดขวาสุดของแถว");
await clickOn(`document.querySelector(".menu [data-ddsort=count]")`);
await sleep(400);
dd = await ddRead();
// แท็กแบ่งกลุ่มตามหมวด เรียงจากมากไปน้อยภายในกลุ่ม
const groups399 = await ev(() => {
  const out = [[]];
  for (const e of document.querySelectorAll(".menu .ddgroup, .menu .ddsub, .menu [role=option]")) {
    if (!e.matches("[role=option]")) out.push([]);
    else if (e.querySelector(".note")) out.at(-1).push(Number(e.querySelector(".note").textContent.trim()));
  }
  return out.filter((g) => g.length);
});
ok(
  groups399.flat().length > 2 && groups399.every((g) => g.every((n, i) => i === 0 || g[i - 1] >= n)),
  "399.1 เรียงตามจำนวนเรื่องมากไปน้อยในทุกหมวด",
  groups399.map((g) => g.slice(0, 3).join(" ")).join(" | "),
);
ok(dd.opts[0].startsWith("แท็กทั้งหมด"), "399.1 ตัวเลือกทั้งหมดอยู่บนสุดเสมอ");
await ev(() => {
  const i = document.querySelector(".menu [data-ddsearch]");
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(i, "tits");
  i.dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(400);
dd = await ddRead();
ok(dd.opts.length > 0 && dd.opts.every((t) => /tits/i.test(t)), "399.1 ค้น tits เหลือเฉพาะแท็กที่มีคำนี้", dd.opts.join(" · "));
await clickOn(`document.querySelector(".menu [data-ddsort=name]")`);
await sleep(300);
await esc();
await openDd("กรองสตูดิโอ");
dd = await ddRead();
ok(
  dd.opts.slice(1).every((t) => /\(\d+\)$/.test(t) && !/[,、]/.test(t)),
  "399 ค่ายมีจำนวนเรื่อง ไม่มีชื่อสองภาษา",
  dd.opts.slice(1, 4).join(" · "),
);
await esc();

// ข้อ 379 381 382 หน้าตรวจทานปก
await nav("ตั้งค่า");
await sleep(800);
await clickOn(`document.querySelector("[data-setnav=adultCovers]")`);
await sleep(1500);
// ข้อ 413 แท็บ ตรวจทานปก กับ ตารางเลขค่าย แสดงทีละอย่าง
await ev(() => document.querySelector("[data-jcov-tab=prefix]")?.click());
await sleep(500);
const prefixRows413 = await ev(() => ({
  rows: document.querySelectorAll("[data-jprefix] tbody tr").length,
  review: !!document.querySelector("[data-jcov-review]"),
}));
ok(
  prefixRows413.rows >= 25 && !prefixRows413.review,
  "413 แท็บตารางเลขค่ายแสดงตาราง ไม่แสดงตรวจทานปก",
  `${prefixRows413.rows} แถว`,
);
await ev(() => document.querySelector("[data-jcov-tab=review]")?.click());
await sleep(800);
ok(
  await ev(() => !!document.querySelector("[data-jcov-review]") && !document.querySelector("[data-jprefix]")),
  "413 แท็บตรวจทานปกแสดงการ์ด ไม่แสดงตาราง",
);
const head4131 = await ev(() => {
  const t = document.querySelector("[data-jcov-review] [data-jcov-tabs]"),
    h = document.querySelector("[data-jcov-review] h3"),
    card = document.querySelector("[data-jcov-review]");
  if (!t || !h) return null;
  const tr = t.getBoundingClientRect(),
    hr = h.getBoundingClientRect(),
    cr = card.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(card).paddingRight);
  return {
    mid: Math.round(Math.abs((tr.top + tr.bottom) / 2 - (hr.top + hr.bottom) / 2)),
    right: Math.round(cr.right - pad - tr.right),
  };
});
ok(
  !!head4131 && head4131.mid <= 3 && head4131.right <= 1,
  "413.1 แท็บแถวเดียวกับหัวข้อการ์ด ชิดขวา",
  JSON.stringify(head4131),
);
const top417 = await ev(() => {
  const card = document.querySelector("[data-jcov-review]");
  return Math.round(
    card.querySelector(".jcov-cardhead").getBoundingClientRect().top - card.getBoundingClientRect().top,
  );
});
ok(top417 <= 14, "417 หัวการ์ดห่างขอบบนไม่เกิน 14 จุด", `${top417}`);
const rv = await ev(() => {
  const card = document.querySelector("[data-jcov-review]");
  return {
    head: card?.querySelector("h3") ? "h3" : card?.querySelector("h2") ? "h2" : "ไม่มี",
    // ใบไกลจอเป็นกล่องเปล่า นับทุกใบจากรายการ ส่วนของในใบดูเฉพาะใบที่วาดแล้ว (BUGS ข้อ 1278.2)
    cards: document.querySelector("[data-jcov-review] .jcov-grid").children.length,
    drawn: document.querySelectorAll("[data-jcov]:has([data-jcov-acts])").length,
    noIcon: [...document.querySelectorAll("[data-jcov] button.btn")].filter(
      (b) => !b.closest("[role=dialog]") && !b.querySelector("svg"),
    ).length,
    boxes: document.querySelectorAll("[data-jcov] .jcov-box").length,
    prefixRows: document.querySelectorAll("[data-jprefix] tbody tr").length,
    arrows: document.querySelectorAll("[data-jcov] [data-jcov-arrow]").length,
    arrowBetween: [...document.querySelectorAll("[data-jcov] [data-jcov-arrow]")].every((a) => {
      const p = a.previousElementSibling?.getBoundingClientRect(),
        n = a.nextElementSibling?.getBoundingClientRect(),
        r = a.getBoundingClientRect();
      return !!p && !!n && r.left >= p.right && r.right <= n.left;
    }),
    tickBox: [...document.querySelectorAll("[data-jcov] button")].filter((b) => /✓/.test(b.textContent)).length,
  };
});
ok(rv.head === "h3", "379 หัวการ์ดเป็น h3 แบบการ์ดอื่นในหน้าตั้งค่า", rv.head);
ok(rv.cards >= 15, "370.11 การ์ดตรวจทานอย่างน้อย 15", `${rv.cards}`);
ok(rv.noIcon === 0, "381 ทุกปุ่มในการ์ดมีไอคอน", `${rv.noIcon} ปุ่มไม่มี`);
ok(rv.drawn >= 4 && rv.boxes >= rv.drawn, "370.11 ไฮไลต์กรอบที่ครอปทุกการ์ด", `${rv.boxes} จาก ${rv.drawn} ใบที่วาด`);
const actsAligned = await ev(() => {
  const cards = [...document.querySelectorAll("[data-jcov]")];
  const byTop = new Map();
  for (const c of cards) {
    const t = Math.round(c.getBoundingClientRect().top);
    const a = c.querySelector("[data-jcov-acts]");
    if (!a) continue;
    (byTop.get(t) ?? byTop.set(t, []).get(t)).push(Math.round(a.getBoundingClientRect().top));
  }
  return [...byTop.values()].every((l) => Math.max(...l) - Math.min(...l) <= 1);
});
ok(actsAligned, "408 การ์ดในแถวเดียวกัน แถวปุ่มอยู่แนวเดียวกัน");
const res414 = await ev(() =>
  [...document.querySelectorAll("[data-jcov]")].map((c) =>
    [...c.querySelectorAll("[data-jcov-res]")].map((x) => x.textContent.trim().replace(/^(ต้นฉบับ|ปก) /, "")),
  ),
);
ok(
  res414.length >= 4 &&
    res414.some((l) => l.length === 2) &&
    res414.every((l) => l.length >= 1 && l.length <= 2 && l.every((t) => /^\d+ × \d+$/.test(t))),
  "414 ใต้ภาพเต็มกับปกตั้งบอกความละเอียดทุกการ์ด",
  res414[0]?.join(" · "),
);
const pills418 = await ev(() =>
  [...document.querySelectorAll("[data-jcov] .jcov-head .javpill")].map((p) => p.textContent.trim()),
);
ok(
  pills418.length > 0 && !pills418.some((t) => /หาสันกล่อง|จำจากค่ายนี้|เทียบกับปกเล็กของเว็บ|ค่าเริ่ม สัดส่วน|ขยับเอง/.test(t)),
  "418 ป้ายวิธีครอปเป็นคำบอกผล",
  [...new Set(pills418.filter((t) => t.startsWith("ครอป") || t.startsWith("ปกตั้ง")))].join(" · "),
);
// ข้อ 420 ช่องค้นหา ค้นรหัส ชื่อนักแสดง ค่าย
const typeSearch = async (t) => {
  await ev(
    new Function(
      `const i = document.querySelector("[data-jcov-review] input[type=search], [data-jcov-review] .searchbox input, [data-jcov-review] input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ${JSON.stringify(t)}); i.dispatchEvent(new Event("input", { bubbles: true }));`,
    ),
  );
  await sleep(400);
  return ev(() => [...document.querySelectorAll("[data-jcov]")].map((c) => c.dataset.jcov));
};
const h421 = await ev(() => [
  ...new Set(
    [...document.querySelectorAll("[data-jcov-review] .jcov-row:first-of-type > :is(button, .tabs, .search)")].map(
      (x) => Math.round(x.getBoundingClientRect().height),
    ),
  ),
]);
ok(h421.length === 1 && h421[0] === 32, "421 แถวบนหน้าตรวจทานปก ทุกตัวสูง 32 เท่ากัน", h421.join(" "));
const s0 = await ev(() => document.querySelectorAll("[data-jcov]").length);
// ใช้เรื่องที่มีอยู่จริงในเครื่อง ไม่ผูกกับชุดตัวอย่าง (BUGS ข้อ 818)
const codes420 = await ev(() => [...document.querySelectorAll("[data-jcov]")].map((e) => e.dataset.jcov)),
  one420 = codes420.find((x) => /^[A-Z]+-\d+$/.test(x)),
  lab420 = one420?.split("-")[0] ?? "";
const s1 = await typeSearch(one420.toLowerCase());
ok(s1.length === 1 && s1[0] === one420, "420 ค้นด้วยรหัส เหลือเรื่องนั้นเรื่องเดียว", `${s1.length} เรื่อง`);
const stu420 = metas.find((m) => m.code === one420)?.studio ?? "";
const s2 = stu420 ? await typeSearch(stu420.toLowerCase()) : [one420];
ok(s2.includes(one420) && lab420.length > 0, "420 ค้นด้วยชื่อค่าย เจอเรื่องของค่ายนั้น", `${s2.length} เรื่อง`);
const s3 = await typeSearch("");
ok(s3.length === s0, "420 ล้างคำค้นแล้วการ์ดกลับมาครบ", `${s3.length} จาก ${s0}`);
ok(rv.arrows === rv.drawn && rv.arrowBetween, "400 ลูกศรอยู่ระหว่างภาพเต็มกับปกตั้งทุกการ์ด", `${rv.arrows}`);
ok(rv.tickBox === 0, "400 ปุ่มปกที่ใช้อยู่ไม่มี ✓ คู่กับไอคอนรูปทรง", `${rv.tickBox}`);
ok(prefixRows413.rows >= 25, "373.1 ตารางเลขค่ายอยู่ในหน้าตั้งค่า", `${prefixRows413.rows}`);
await clickOn(`[...document.querySelectorAll("[data-jcov] button")].find((b) => b.textContent.includes("ครอปละเอียด"))`);
await sleep(1500);
const ed = await ev(() => ({
  open: !!document.querySelector("[data-pxc]"),
  stat: document.querySelector("[data-pxc-stat]")?.textContent ?? "",
  h: Math.round(document.querySelector(".dlg")?.getBoundingClientRect().height ?? 9999),
  vh: innerHeight,
  z: [...document.querySelectorAll(".pxc-zrow button")].map((b) => Math.round(b.getBoundingClientRect().width)),
}));
ok(ed.open, "382 หน้าครอปละเอียดเปิดได้");
ok(/กว้าง \d+ × สูง \d+ จุด/.test(ed.stat), "382 บอกขนาดกรอบเป็นจุดภาพ", ed.stat.slice(0, 60));
ok(ed.h <= ed.vh, "382 หน้าครอปละเอียดพอดีจอ", `${ed.h} ≤ ${ed.vh}`);
ok(ed.z.length === 4 && ed.z.every((w) => w === ed.z[0]), "662 ปุ่มมุมมองภาพ 4 ปุ่มกว้างเท่ากัน", ed.z.join(" "));
await clickOn(`document.querySelector('[data-pxc-edge="left"]')`);
const l0 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
await clickOn(`document.querySelector('[data-pxc-nudge="1"]')`);
const l1 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
await clickOn(`document.querySelector(".pxc-resetbtn")`);
const l2 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
ok(l1 === l0 + 1 && l2 === l0, "662.29 ขยับขอบ +1 และคืนกรอบเดิมได้", `${l0} → ${l1} → ${l2}`);
const z0 = await ev(() => document.querySelector("[data-pxc-hud]")?.textContent ?? "");
const cv = await c.box("[data-pxc-canvas]");
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: cv.x, y: cv.y, deltaX: 0, deltaY: -120 });
await sleep(250);
const z1 = await ev(() => document.querySelector("[data-pxc-hud]")?.textContent ?? "");
ok(z0 !== z1, "662.1 ล้อเมาส์ซูมหน้าครอปได้", `${z0} → ${z1}`);
await esc();

export {
  readdirSync,
  connect,
  sleep,
  c,
  ev,
  inv,
  pass,
  fail,
  ok,
  mark,
  clickOn,
  nav,
  esc,
  parse,
  uc,
  pre,
  covers,
  lib,
  linkedStore,
  dlg,
  sub,
  metas,
  noAct,
  barH,
  openDd,
  ddRead,
  dd,
  groups399,
  prefixRows413,
  head4131,
  top417,
  rv,
  actsAligned,
  res414,
  pills418,
  typeSearch,
  h421,
  s0,
  codes420,
  one420,
  lab420,
  s1,
  stu420,
  s2,
  s3,
  ed,
  l0,
  l1,
  l2,
  z0,
  cv,
  z1,
};
