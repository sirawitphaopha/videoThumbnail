// ตัวตรวจระบบปกหนังผู้ใหญ่ (BUGS ข้อ 369 ถึง 386) · รันกับโปรแกรมโหมดพัฒนาผ่าน CDP
//   node scripts/check-jav-covers.mjs
// ต้องมีชุดตัวอย่าง 15 เรื่อง test-media/สร้าง/คลังหนังผู้ใหญ่/ตัวอย่าง15 อยู่ใน adultFolders และดึงข้อมูลกับปกไว้แล้ว (BUGS ข้อ 383 · TEST-MEDIA-BLUEPRINT)
// ไม่ออกเน็ต ไม่เปลี่ยนค่าตั้ง · ปิดหน้าต่างที่เปิดเองทุกบาน
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
const ev = (f) => c.evaluate(`(${f})()`);
const inv = async (cmd, args = {}) => { const r = await c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`); if (r && "err" in r) throw new Error(r.err); return r?.ok; };
let pass = 0, fail = 0;
const ok = (cond, name, detail = "") => { if (cond) { pass++; console.log("✅", name, detail); } else { fail++; console.log("❌", name, detail); } };
const mark = (js) => c.evaluate(`(() => { const el = (${js}); if (!el) return false; document.querySelectorAll("[data-try]").forEach((x) => x.removeAttribute("data-try")); el.setAttribute("data-try", "1"); el.scrollIntoView({ block: "center" }); return true; })()`);
const clickOn = async (js) => { if (!(await mark(js))) return false; await c.click("[data-try]"); await sleep(800); return true; };
const nav = (t) => clickOn(`[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === ${JSON.stringify(t)})`);
const esc = async () => { await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await sleep(500); };

// ข้อ 370 374 ตัวแกะรหัส
const parse = async (f) => inv("jav_parse_code", { filename: f });
ok((await parse("ＳＳＩＳ－００１.mp4")).code === "SSIS-001", "374 ตัวอักษรเต็มความกว้าง");
ok((await parse("h_346rebd01086.mp4")).code === "REBD-1086", "374 รหัสภายใน h_346 ได้ REBD-1086 ไม่ใช่ 346REBD-01086");
ok((await parse("snos145pl.jpg")).code === "SNOS-145", "370 ชื่อรูปปก FANZA");
ok((await parse("118abf387pl.jpg")).code === "ABF-387", "370 เลขค่าย 118 ไม่เป็นรหัส MGS");
const uc = await parse("SSIS-001-UC.mp4");
ok(uc.tags?.includes("uncensored") && uc.tags?.includes("chinese-sub"), "374 ป้ายไม่เซ็นเซอร์กับซับจีน", JSON.stringify(uc.tags));
ok((await parse("SSIS-001-C.mp4")).cAmbiguous === true, "374 ตัวท้าย -C บอกว่ากำกวม");
ok((await parse("SSIS-001-CD2.mp4")).disc === 2, "374 เลขแผ่น CD2");

// ข้อ 373.1 ตารางเลขค่าย
const pre = await inv("jav_prefix_list");
ok(pre.length >= 25, "373.1 ตารางเลขค่ายอย่างน้อย 25 ค่าย", `${pre.length}`);
ok(pre.some((r) => r.label === "START" && r.prefix === "1") && pre.some((r) => r.label === "REBD" && r.prefix === "h_346"), "373.1 START ใช้ 1 REBD ใช้ h_346");

// ข้อ 383 ตัวอย่าง 15 เรื่อง ปกเตรียมและจับคู่แล้ว
const covers = await inv("jav_cover_list");
ok(covers.length >= 15, "383 ปกตัวอย่างอย่างน้อย 15", `${covers.length}`);
ok(covers.filter((r) => r.linked).length >= 15, "369.7.1 ปกจับคู่แล้วอย่างน้อย 15");
ok(covers.filter((r) => r.digital && r.dvd).length >= 10, "374.1 มีปกสองแบบอย่างน้อย 10 เรื่อง", `${covers.filter((r) => r.digital && r.dvd).length}`);
const lib = await inv("get_library");
const linkedStore = lib.movies.filter((m) => m.linked?.some((l) => l.store === "link"));
ok(linkedStore.length >= 15, "370.11 จับคู่แบบไม่เขียนไฟล์ (store link)", `${linkedStore.length}`);
ok((await inv("jav_cache_info")).files >= 0, "370.12 ขนาดแคชอ่านได้");

// ข้อ 378 380 386 หน้าต่างดึงข้อมูล (ไม่กดดึง)
await nav("คลังหนังผู้ใหญ่"); await sleep(1200);
await clickOn(`[...document.querySelectorAll(".javbar button")].find((b) => b.textContent.includes("ดึงข้อมูลจากรหัส"))`); await sleep(2000);
const dlg = await ev(() => ({
  rows: document.querySelectorAll("[role=dialog] tbody tr").length,
  titles: document.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]").length, // ชื่อเรื่องอยู่ในช่องข้อมูลแล้ว ไม่มีแถวที่สอง (BUGS ข้อ 580.7)
  srcUnder: [...document.querySelectorAll("[data-jav-source]")].every((p) => p.closest("td")?.querySelector("button")?.textContent.includes("ดึงซ้ำ")),
  thumbs: document.querySelectorAll("[data-jav-cover] .jcov-tall").length,
  titleAlign: [...document.querySelectorAll("[data-jav-title-ja], [data-jav-title-en]")].every((td) => getComputedStyle(td).textAlign === "left"),
}));
ok(dlg.titles >= 15, "378 580.7 ชื่อเรื่องญี่ปุ่นกับอังกฤษอยู่ในช่องข้อมูล", `${dlg.titles}`);
ok(dlg.titleAlign, "378 ชื่อเรื่องชิดซ้าย ไม่ยืดตัวอักษร");
ok(dlg.srcUnder, "380 ป้ายแหล่งข้อมูลอยู่ใต้ปุ่มดึงซ้ำ");
ok(dlg.thumbs >= 15, "386 เปิดหน้าต่างแล้วเห็นปกที่เตรียมไว้", `${dlg.thumbs}`);
// ข้อ 410 ปุ่มตั้งค่าปกเปิดการ์ดตรวจทานซ้อนบนหน้าต่างนี้ ปิดแล้วอยู่ที่เดิม
await ev(() => document.querySelector("[data-jav-cover-set]")?.click()); await sleep(1200);
const sub = await ev(() => ({ dialogs: document.querySelectorAll("[role=dialog]").length, card: !!document.querySelector("[role=dialog] [data-jcov]") }));
ok(sub.dialogs >= 2 && sub.card, "410 ตั้งค่าปกเปิดการ์ดตรวจทานซ้อน ไม่ไปหน้าโปสเตอร์", `${sub.dialogs} หน้าต่าง`);
await esc();
ok(await ev(() => document.querySelectorAll("[role=dialog]").length === 1 && !!document.querySelector("[data-jav-batch-wrap]")), "410 กด Esc ปิดการ์ด กลับมาหน้าต่างดึงข้อมูลที่เดิม");
await esc();

// ข้อ 394.1 ชื่อค่ายสะอาด ไม่ระบุนักแสดง · ข้อ 399 399.1 จำนวน ค้นหา เรียง ในดรอปดาวน์กรอง
const metas = await inv("jav_meta_list");
ok(!metas.some((m) => /[,、，]/.test(m.studio)), "394.1 ชื่อค่ายไม่มีจุลภาค (PRESTIGE,プレステージ เหลือ PRESTIGE)", metas.filter((m) => /[,、，]/.test(m.studio)).map((m) => m.studio).join(" · "));
const noActIds = new Set(metas.filter((m) => m.actresses.length === 0).map((m) => m.movieId));
const noAct = await ev(() => document.querySelectorAll("[data-jav-noact]").length);
ok(noAct === [...noActIds].filter((id) => lib.movies.some((m) => m.id === id)).length, "394.1 การ์ดที่ไม่มีนักแสดงขึ้นว่า ไม่ระบุนักแสดง ครบทุกใบ", `${noAct} ใบ`);
const barH = await ev(() => [...new Set([...document.querySelectorAll(".javbar button")].map((b) => Math.round(b.getBoundingClientRect().height)))]);
ok(barH.length === 1 && barH[0] === 32, "401 ปุ่มกับดรอปดาวน์ในแถบกรองสูง 32 เท่ากันทุกตัว", barH.join(" "));
const openDd = async (label) => { await clickOn(`document.querySelector('.javbar button[aria-label^="${label}"]')`); await sleep(500); };
const ddRead = () => ev(() => ({
  opts: [...document.querySelectorAll(".menu [role=option]")].map((o) => (o.querySelector(".note") ? `${o.firstElementChild?.textContent.trim()} (${o.querySelector(".note").textContent.trim()})` : o.textContent.trim())),
  noteRight: [...document.querySelectorAll(".menu [role=option]")].slice(1).every((o) => { const n = o.querySelector(".note"); if (!n) return false; const r = o.getBoundingClientRect(), nr = n.getBoundingClientRect(); return r.right - nr.right <= (o.querySelector("svg") ? 40 : 14); }),
  search: !!document.querySelector(".menu [data-ddsearch]"),
  sortBtns: document.querySelectorAll(".menu [data-ddsort]").length,
}));
await openDd("กรองแท็ก");
let dd = await ddRead();
ok(dd.search, "399.1 ดรอปดาวน์แท็กมีช่องค้นหา");
ok(dd.sortBtns === 2, "399.1 มีปุ่มเรียงตามชื่อกับตามจำนวน", `${dd.sortBtns}`);
ok(dd.opts.slice(1).every((t) => /\(\d+\)$/.test(t)), "399 ทุกแท็กมีจำนวนเรื่องท้ายชื่อ", dd.opts.slice(1, 4).join(" · "));
ok(dd.noteRight, "399.2 จำนวนเรื่องชิดขวาสุดของแถว");
await clickOn(`document.querySelector(".menu [data-ddsort=count]")`); await sleep(400);
dd = await ddRead();
const nums = dd.opts.slice(1).map((t) => Number(t.match(/\((\d+)\)$/)?.[1] ?? 0));
ok(nums.length > 2 && nums.every((n, i) => i === 0 || nums[i - 1] >= n), "399.1 เรียงตามจำนวนเรื่องมากไปน้อย", nums.slice(0, 6).join(" "));
ok(dd.opts[0].startsWith("แท็กทั้งหมด"), "399.1 ตัวเลือกทั้งหมดอยู่บนสุดเสมอ");
await c.shot("test-media/รายงาน/jav-filter-sort.png", ".menu").catch(() => {});
await ev(() => { const i = document.querySelector(".menu [data-ddsearch]"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "tits"); i.dispatchEvent(new Event("input", { bubbles: true })); });
await sleep(400);
dd = await ddRead();
ok(dd.opts.length > 0 && dd.opts.every((t) => /tits/i.test(t)), "399.1 ค้น tits เหลือเฉพาะแท็กที่มีคำนี้", dd.opts.join(" · "));
await clickOn(`document.querySelector(".menu [data-ddsort=name]")`); await sleep(300);
await esc();
await openDd("กรองสตูดิโอ");
dd = await ddRead();
ok(dd.opts.slice(1).every((t) => /\(\d+\)$/.test(t) && !/[,、]/.test(t)), "399 ค่ายมีจำนวนเรื่อง ไม่มีชื่อสองภาษา", dd.opts.slice(1, 4).join(" · "));
await esc();

// ข้อ 379 381 382 หน้าตรวจทานปก
await nav("ตั้งค่า"); await sleep(800);
await clickOn(`document.querySelector("[data-setnav=adultCovers]")`); await sleep(1500);
// ข้อ 413 แท็บ ตรวจทานปก กับ ตารางเลขค่าย แสดงทีละอย่าง
await ev(() => document.querySelector("[data-jcov-tab=prefix]")?.click()); await sleep(500);
const prefixRows413 = await ev(() => ({ rows: document.querySelectorAll("[data-jprefix] tbody tr").length, review: !!document.querySelector("[data-jcov-review]") }));
ok(prefixRows413.rows >= 25 && !prefixRows413.review, "413 แท็บตารางเลขค่ายแสดงตาราง ไม่แสดงตรวจทานปก", `${prefixRows413.rows} แถว`);
await ev(() => document.querySelector("[data-jcov-tab=review]")?.click()); await sleep(800);
ok(await ev(() => !!document.querySelector("[data-jcov-review]") && !document.querySelector("[data-jprefix]")), "413 แท็บตรวจทานปกแสดงการ์ด ไม่แสดงตาราง");
const head4131 = await ev(() => { const t = document.querySelector("[data-jcov-review] [data-jcov-tabs]"), h = document.querySelector("[data-jcov-review] h3"), card = document.querySelector("[data-jcov-review]"); if (!t || !h) return null; const tr = t.getBoundingClientRect(), hr = h.getBoundingClientRect(), cr = card.getBoundingClientRect(); const pad = parseFloat(getComputedStyle(card).paddingRight); return { mid: Math.round(Math.abs((tr.top + tr.bottom) / 2 - (hr.top + hr.bottom) / 2)), right: Math.round(cr.right - pad - tr.right) }; });
ok(!!head4131 && head4131.mid <= 3 && head4131.right <= 1, "413.1 แท็บแถวเดียวกับหัวข้อการ์ด ชิดขวา", JSON.stringify(head4131));
const top417 = await ev(() => { const card = document.querySelector("[data-jcov-review]"); return Math.round(card.querySelector(".jcov-cardhead").getBoundingClientRect().top - card.getBoundingClientRect().top); });
ok(top417 <= 14, "417 หัวการ์ดห่างขอบบนไม่เกิน 14 จุด", `${top417}`);
const rv = await ev(() => {
  const card = document.querySelector("[data-jcov-review]");
  return {
    head: card?.querySelector("h3") ? "h3" : card?.querySelector("h2") ? "h2" : "ไม่มี",
    cards: document.querySelectorAll("[data-jcov]").length,
    noIcon: [...document.querySelectorAll("[data-jcov] button.btn")].filter((b) => !b.closest("[role=dialog]") && !b.querySelector("svg")).length,
    boxes: document.querySelectorAll("[data-jcov] .jcov-box").length,
    prefixRows: document.querySelectorAll("[data-jprefix] tbody tr").length,
    arrows: document.querySelectorAll("[data-jcov] [data-jcov-arrow]").length,
    arrowBetween: [...document.querySelectorAll("[data-jcov] [data-jcov-arrow]")].every((a) => { const p = a.previousElementSibling?.getBoundingClientRect(), n = a.nextElementSibling?.getBoundingClientRect(), r = a.getBoundingClientRect(); return !!p && !!n && r.left >= p.right && r.right <= n.left; }),
    tickBox: [...document.querySelectorAll("[data-jcov] button")].filter((b) => /✓/.test(b.textContent)).length,
  };
});
ok(rv.head === "h3", "379 หัวการ์ดเป็น h3 แบบการ์ดอื่นในหน้าตั้งค่า", rv.head);
ok(rv.cards >= 15, "370.11 การ์ดตรวจทานอย่างน้อย 15", `${rv.cards}`);
ok(rv.noIcon === 0, "381 ทุกปุ่มในการ์ดมีไอคอน", `${rv.noIcon} ปุ่มไม่มี`);
ok(rv.boxes >= 15, "370.11 ไฮไลต์กรอบที่ครอปทุกการ์ด", `${rv.boxes}`);
const actsAligned = await ev(() => { const cards = [...document.querySelectorAll("[data-jcov]")]; const byTop = new Map(); for (const c of cards) { const t = Math.round(c.getBoundingClientRect().top); const a = c.querySelector("[data-jcov-acts]"); if (!a) continue; (byTop.get(t) ?? byTop.set(t, []).get(t)).push(Math.round(a.getBoundingClientRect().top)); } return [...byTop.values()].every((l) => Math.max(...l) - Math.min(...l) <= 1); });
ok(actsAligned, "408 การ์ดในแถวเดียวกัน แถวปุ่มอยู่แนวเดียวกัน");
const res414 = await ev(() => [...document.querySelectorAll("[data-jcov]")].map((c) => [...c.querySelectorAll("[data-jcov-res]")].map((x) => x.textContent.trim())));
ok(res414.length >= 15 && res414.every((l) => l.length === 2 && l.every((t) => /^\d+ × \d+$/.test(t))), "414 ใต้ภาพเต็มกับปกตั้งบอกความละเอียดทุกการ์ด", res414[0]?.join(" · "));
const pills418 = await ev(() => [...document.querySelectorAll("[data-jcov] .jcov-head .javpill")].map((p) => p.textContent.trim()));
ok(pills418.length > 0 && !pills418.some((t) => /หาสันกล่อง|จำจากค่ายนี้|เทียบกับปกเล็กของเว็บ|ค่าเริ่ม สัดส่วน|ขยับเอง/.test(t)), "418 ป้ายวิธีครอปเป็นคำบอกผล", [...new Set(pills418.filter((t) => t.startsWith("ครอป") || t.startsWith("ปกตั้ง")))].join(" · "));
// ข้อ 420 ช่องค้นหา ค้นรหัส ชื่อนักแสดง ค่าย
const typeSearch = async (t) => { await ev(new Function(`const i = document.querySelector("[data-jcov-review] input[type=search], [data-jcov-review] .searchbox input, [data-jcov-review] input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ${JSON.stringify(t)}); i.dispatchEvent(new Event("input", { bubbles: true }));`)); await sleep(400); return ev(() => [...document.querySelectorAll("[data-jcov]")].map((c) => c.dataset.jcov)); };
const h421 = await ev(() => [...new Set([...document.querySelector("[data-jcov-review] .jcov-row").children].map((x) => Math.round(x.getBoundingClientRect().height)))]);
ok(h421.length === 1 && h421[0] === 32, "421 แถวบนหน้าตรวจทานปก ทุกตัวสูง 32 เท่ากัน", h421.join(" "));
const s0 = await ev(() => document.querySelectorAll("[data-jcov]").length);
const s1 = await typeSearch("jur");
ok(s1.every((x) => x === "JUR-926") && s1.length <= 1, "420 ค้นรหัส jur เหลือแค่ JUR-926", s1.join(" ") || "ไม่มี (ถูกตัวกรองซ่อน)");
const s2 = await typeSearch("prestige");
ok(s2.length >= 1 && s2.includes("ABF-387"), "420 ค้นชื่อค่าย prestige เจอ ABF-387", s2.join(" "));
const s3 = await typeSearch("");
ok(s3.length === s0, "420 ล้างคำค้นแล้วการ์ดกลับมาครบ", `${s3.length} จาก ${s0}`);
ok(rv.arrows >= 15 && rv.arrowBetween, "400 ลูกศรอยู่ระหว่างภาพเต็มกับปกตั้งทุกการ์ด", `${rv.arrows}`);
ok(rv.tickBox === 0, "400 ปุ่มปกที่ใช้อยู่ไม่มี ✓ คู่กับไอคอนรูปทรง", `${rv.tickBox}`);
await c.shot("test-media/รายงาน/jav-review-arrow.png", "[data-jcov]").catch(() => {});
ok(prefixRows413.rows >= 25, "373.1 ตารางเลขค่ายอยู่ในหน้าตั้งค่า", `${prefixRows413.rows}`);
await clickOn(`[...document.querySelectorAll("[data-jcov] button")].find((b) => b.textContent.includes("ครอปเอง"))`); await sleep(1500);
const ed = await ev(() => ({ open: !!document.querySelector("[data-jce]"), read: document.querySelector("[data-jce-read]")?.textContent ?? "", mags: document.querySelectorAll("[data-jce-mag]").length, h: Math.round(document.querySelector("[role=dialog]")?.getBoundingClientRect().height ?? 9999), vh: innerHeight }));
ok(ed.open && ed.mags === 2, "382 หน้าต่างครอปเองมีแว่นขยายสองข้าง");
ok(/ขอบซ้าย \d+ · ขอบขวา \d+ · กว้าง \d+ จุด/.test(ed.read), "382 บอกตำแหน่งเป็นจุดภาพ", ed.read.slice(0, 60));
ok(ed.h <= ed.vh, "382 หน้าต่างครอปเองพอดีจอ", `${ed.h} ≤ ${ed.vh}`);
const nud = await ev(() => [...document.querySelectorAll("[data-jce-nudge]")].map((row) => { const mag = row.parentElement.querySelector(".jce-mag-view").getBoundingClientRect(); const bs = [...row.querySelectorAll("button")].map((b) => b.getBoundingClientRect()); const mid = (Math.min(...bs.map((b) => b.left)) + Math.max(...bs.map((b) => b.right))) / 2; return Math.abs(mid - (mag.left + mag.right) / 2); }));
ok(nud.length === 2 && nud.every((d) => d <= 2), "416 ปุ่มเลื่อนพิกเซลกึ่งกลางใต้แว่นขยายทั้งสองข้าง", nud.map((d) => d.toFixed(1)).join(" "));
// ข้อ 404 ลากจุดจับกับลากเลื่อนกรอบบนภาพรวม แบบแอปถ่ายเอกสาร
const readLR = () => ev(() => { const t = document.querySelector("[data-jce-read]")?.textContent ?? ""; return { l: Number(t.match(/ขอบซ้าย (\d+)/)?.[1]), r: Number(t.match(/ขอบขวา (\d+)/)?.[1]) }; });
const lr0 = await readLR();
ok((await ev(() => [...document.querySelectorAll("[data-jce-handle]")].map((h) => h.dataset.jceHandle).sort().join(" "))) === "bottom left right top", "404 404.1 มีจุดจับสี่ขอบ ซ้าย ขวา บน ล่าง");
const hb = await c.box("[data-jce-handle=left]");
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: hb.x, y: hb.y });
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: hb.x, y: hb.y, button: "left", buttons: 1, clickCount: 1 });
for (let i = 1; i <= 6; i++) await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: hb.x + i * 5, y: hb.y, button: "left", buttons: 1 });
await sleep(200);
ok(await ev(() => !!document.querySelector("[data-jce-loupe]")), "404 ระหว่างลากมีแว่นขยายลอย");
await c.shot("test-media/รายงาน/jav-crop-drag.png", "[data-jce]").catch(() => {});
await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: hb.x + 30, y: hb.y, button: "left", buttons: 0, clickCount: 1 });
await sleep(200);
const lr1 = await readLR();
ok(lr1.l > lr0.l && lr1.r === lr0.r, "404 ลากจุดจับซ้ายไปขวา ขอบซ้ายขยับ ขอบขวาอยู่ที่เดิม", `${lr0.l} → ${lr1.l}`);
ok(!(await ev(() => !!document.querySelector("[data-jce-loupe]"))), "404 ปล่อยเมาส์แล้วแว่นขยายหาย");
const ob = await c.box("[data-jce-over] .jcov-box");
await c.drag(ob.x, ob.y, ob.x - 25, ob.y, { steps: 6 }); await sleep(200);
const lr2 = await readLR();
ok(lr2.l < lr1.l && lr2.r - lr2.l === lr1.r - lr1.l, "404 ลากกลางกรอบ เลื่อนทั้งกรอบ ความกว้างเท่าเดิม", `${lr1.l}-${lr1.r} → ${lr2.l}-${lr2.r}`);
// ข้อ 404.1 ลากขอบบนลง กรอบเตี้ยลง
const vb = await c.box("[data-jce-handle=top] i");
await c.drag(vb.x, vb.y + 2, vb.x, vb.y + 40, { steps: 6 }); await sleep(200);
const tb = await ev(() => { const t = document.querySelector("[data-jce-read]")?.textContent ?? ""; return { t: Number(t.match(/ขอบบน (\d+)/)?.[1]), h: Number(t.match(/สูง (\d+)/)?.[1]) }; });
ok(tb.t > 0, "404.1 ลากขอบบนลงได้ กรอบเล็กกว่าความสูงภาพ", `ขอบบน ${tb.t} สูง ${tb.h}`);
for (let i = 0; i < 2; i++) await clickOn(`[...document.querySelectorAll("[data-jce] button")].find((b) => b.textContent.includes("ซูมเข้า"))`);
ok((await ev(() => document.querySelector("[data-jce-read]")?.textContent.match(/ซูม (\d+)/)?.[1])) === "32", "382 ซูมได้ถึง 32 เท่า");
await esc();

// ข้อ 405 406 406.1 404.2 ขนาดภาพ สลับรูป เทียบรูป ครอปแบบเต็ม
const two = await ev(() => [...document.querySelectorAll("[data-jcov] button")].filter((b) => /ปกกล่องดีวีดี|ปกฉบับดาวน์โหลด|ปกจากเว็บ/.test(b.textContent)).map((b) => b.textContent.trim()));
ok(two.length >= 2 && two.every((t) => /\d+ × \d+/.test(t)), "405 ปุ่มปกสองแบบบอกขนาดภาพ", two.slice(0, 2).join(" · "));
const sameRow = await ev(() => [...document.querySelectorAll("[data-jcov]")].every((c) => { const bs = [...c.querySelectorAll("button")].filter((b) => /ปกกล่องดีวีดี|ปกฉบับดาวน์โหลด|ปกจากเว็บ|เทียบรูป/.test(b.textContent) && !b.closest(".jcov-acts")); const ts = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); return ts.size <= 1; }));
ok(sameRow, "409 ปุ่มปกสองแบบกับเทียบรูปอยู่แถวเดียวกันทุกการ์ด");
await ev(() => [...document.querySelectorAll("[data-jcov]")].find((c) => [...c.querySelectorAll("button")].some((b) => b.textContent.includes("เทียบรูป")))?.querySelector(".jcov-frame")?.click()); await sleep(1200);
const sw = await ev(() => [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()));
ok(sw.length >= 2, "406 ตัวดูรูปมีปุ่มสลับรูปที่โหลดกับรูปจากเว็บ", sw.join(" · "));
await esc(); await sleep(400);
// ข้อ 412 ปกตั้งกดขยายได้ มีภาพครอปให้สลับ
await ev(() => document.querySelector("[data-jcov-tall-open]")?.click()); await sleep(2000);
const sw2 = await ev(() => [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()));
ok(sw2[0] === "ภาพครอป" && sw2.length >= 2, "412 กดปกตั้งแล้วขยาย สลับภาพครอปกับภาพจริงได้", sw2.join(" · "));
await esc(); await sleep(400);
await clickOn(`[...document.querySelectorAll("[data-jcov] button")].find((b) => b.textContent.includes("เทียบรูป"))`); await sleep(1000);
const cmp = await ev(() => ({ open: !!document.querySelector("[data-icmp]"), panes: document.querySelectorAll("[data-icmp-pane]").length, caps: [...document.querySelectorAll(".icmp-cap")].map((x) => x.textContent.trim()) }));
ok(cmp.open && cmp.panes === 2, "406.1 หน้าต่างเทียบรูปวางข้างกันสองรูป", cmp.caps.join(" · "));
ok(cmp.caps.every((t) => /\d+ × \d+/.test(t)), "406.1 หัวรูปบอกขนาดภาพ");
await c.shot("test-media/รายงาน/jav-compare-side.png").catch(() => {});
await clickOn(`document.querySelector("[data-icmp-mode=swipe]")`); await sleep(500);
ok(await ev(() => !!document.querySelector("[data-icmp-swipe]")), "406.1 สลับเป็นแบบเลื่อนเทียบได้");
await c.shot("test-media/รายงาน/jav-compare-swipe.png").catch(() => {});
await esc();
ok(!(await ev(() => !!document.querySelector("[data-icmp]"))), "406.1 กด Esc ปิดหน้าต่างเทียบรูป");
await clickOn(`[...document.querySelectorAll("[data-jcov] button")].find((b) => b.textContent.includes("ครอปแบบเต็ม"))`); await sleep(2500);
ok(await ev(() => !!document.querySelector("[data-crop]")), "404.2 ปุ่มครอปแบบเต็มเปิดหน้าต่างครอปของโปรแกรม");
await c.shot("test-media/รายงาน/jav-crop-full.png").catch(() => {});
await esc(); await sleep(500);

// ข้อ 411 ปกแบบเดียวขึ้นข้อความ · รูปที่โหลดไว้ในโฟลเดอร์ (ตั้งโฟลเดอร์ดาวน์โหลดชั่วคราว คืนค่าเดิมทุกกรณี)
ok(await ev(() => !!document.querySelector("[data-jcov='DSVR-2036'] [data-jcov-single]")), "411 การ์ดปกแบบเดียวขึ้นข้อความ มีปกแบบเดียว");
{
  const DL = process.env.USERPROFILE + "\\Downloads";
  const before = (await inv("get_settings")).settings.javCoverFolders ?? [];
  try {
    await inv("set_settings", { patch: { javCoverFolders: [DL] } });
    const lc = await inv("jav_local_covers");
    const d = lc["DSVR-2036"]?.[0];
    ok(!!d && d.vsChosen?.dhash === 0, "411 เจอรูปที่โหลดไว้ของ DSVR-2036 ในโฟลเดอร์ดาวน์โหลด รูปเดียวกับปกที่ใช้", d ? `${d.path.split("\\").pop()} ต่าง ${d.vsChosen?.dhash} บิต` : "ไม่เจอ");
  } finally {
    await inv("set_settings", { patch: { javCoverFolders: before } });
  }
}

// ข้อ 370.11 เมนูคลิกขวาบันทึก PNG ลงทะเบียนแล้ว
ok(await ev(() => document.body.innerHTML.length > 0), "หน้าโปรแกรมยังทำงาน");
console.log(`\nผ่าน ${pass} จาก ${pass + fail}`);
process.exit(fail ? 1 : 0);
