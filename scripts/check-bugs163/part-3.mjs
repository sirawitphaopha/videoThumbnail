// part-3 · ส่วนหนึ่งของ check-bugs163.mjs บรรทัด 532 ถึง 850 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, T, avDrop, click, clickText, nav, wait } from "./part-1.mjs";
import { brAudio } from "./part-2.mjs";

T[6] = async (p, check) => {
  await p.evaluate(() => {
    localStorage.removeItem("br-wave-fold");
    localStorage.removeItem("br-ov-fold");
  });
  await brAudio(p);
  await p.waitForSelector("[data-brnwavecv=ready]", { timeout: 8000 }).catch(() => {});
  const w = await p.evaluate(() => {
    const wv = document.querySelector("[data-brnwave] .brn-wave"),
      pl = document.querySelector("[data-brnplot]"),
      ov = document.querySelector(".brn-ov");
    if (!wv || !pl) return null;
    const a = wv.getBoundingClientRect(),
      b = pl.getBoundingClientRect(),
      o = ov.getBoundingClientRect();
    return {
      wl: a.left,
      ww: a.width,
      pl: b.left,
      pw: b.width,
      below: a.top >= o.bottom - 1,
      above: a.bottom <= b.top + 1,
      ready: document.querySelector("[data-brnwavecv]").dataset.brnwavecv,
    };
  });
  check(
    "163.6 ไฟล์เสียงขึ้นรูปคลื่นเสียงใต้แถบภาพรวม เหนือกราฟบิตเรต ขอบซ้ายและความกว้างตรงกับกราฟบิตเรต",
    !!w && w.ready === "ready" && w.below && w.above && Math.abs(w.wl - w.pl) < 1 && Math.abs(w.ww - w.pw) < 1,
    JSON.stringify(w),
  );
  // มีคลื่นจริงในพื้นที่กราฟ (จุดสีจุดเน้นเยอะพอ)
  const ink = await p.evaluate(() => {
    const c = document.querySelector("[data-brnwavecv]"),
      g = c.getContext("2d"),
      d = g.getImageData(Math.round(c.width * 0.3), 0, Math.round(c.width * 0.4), c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] < 200) n++;
    return n;
  });
  check("163.6 รูปคลื่นวาดคลื่นจริงในพื้นที่กราฟ", ink > 500, String(ink));
  if (process.env.SHOTS) {
    await p.screenshot({ path: `${process.env.SHOTS}/บิตเรต-รูปคลื่น.png` });
  }
  // ชี้ในกราฟบิตเรต ขีดในรูปคลื่นขึ้นตรงตำแหน่งเดียวกัน
  const pb = await p.evaluate(() => {
    const r = document.querySelector("[data-brnplot]").getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  await p.mouse.move(pb.x + pb.w * 0.5, pb.y + pb.h * 0.5);
  await wait(p, 200);
  const xh = await p.evaluate(() => {
    const l = document.querySelector("[data-brnwavexh]"),
      wv = document.querySelector("[data-brnwave] .brn-wave");
    return l ? l.getBoundingClientRect().left - wv.getBoundingClientRect().left : null;
  });
  check(
    "163.6 ชี้ในกราฟบิตเรตแล้วขีดในรูปคลื่นตรงตำแหน่งเดียวกัน",
    xh != null && Math.abs(xh - pb.w * 0.5) < 2,
    JSON.stringify({ xh, want: pb.w * 0.5 }),
  );
  // ชี้ในรูปคลื่น กราฟบิตเรตขึ้นกล่องบอกค่าของเวลานั้น
  const wb = await p.evaluate(() => {
    const r = document.querySelector("[data-brnwave] .brn-wave").getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  await p.mouse.move(wb.x + wb.w * 0.4, wb.y + wb.h / 2);
  await wait(p, 200);
  const tip = await p.evaluate(() => !!document.querySelector("[data-brntip]"));
  check("163.6 ชี้ในรูปคลื่นแล้วกราฟบิตเรตขึ้นกล่องบอกค่าของเวลาเดียวกัน", tip, "");
  // ซูมกราฟบิตเรต รูปคลื่นตามช่วงเดียวกัน (ซูมเข้าแล้วภาพเปลี่ยน)
  const before = await p.evaluate(() => document.querySelector("[data-brnwavecv]").toDataURL().length);
  await click(p, "[data-brnzoomin]");
  await wait(p, 600);
  const after = await p.evaluate(() => document.querySelector("[data-brnwavecv]").toDataURL().length);
  check("163.6 ซูมกราฟบิตเรตแล้วรูปคลื่นเปลี่ยนตามช่วงที่ซูม", before !== after, JSON.stringify({ before, after }));
  // พับรูปคลื่นกับพับภาพรวมได้แยกกัน จำไว้
  await click(p, "[data-brnwavefold]");
  await wait(p, 200);
  const f1 = await p.evaluate(() => ({
    wave: !!document.querySelector("[data-brnwave]"),
    ov: !document.querySelector(".brn-ov").hidden,
    saved: localStorage.getItem("br-wave-fold"),
  }));
  await click(p, "[data-brnovfold]");
  await wait(p, 200);
  const f2 = await p.evaluate(() => ({
    ov: !document.querySelector(".brn-ov").hidden,
    saved: localStorage.getItem("br-ov-fold"),
  }));
  check(
    "163.6 พับรูปคลื่นแล้วภาพรวมยังอยู่ พับภาพรวมได้แยก และจำไว้ทั้งคู่",
    !f1.wave && f1.ov && f1.saved === "1" && !f2.ov && f2.saved === "1",
    JSON.stringify({ f1, f2 }),
  );
  await click(p, "[data-brnwavefold]");
  await click(p, "[data-brnovfold]");
  await wait(p, 300);
  const f3 = await p.evaluate(() => ({
    wave: !!document.querySelector("[data-brnwave]"),
    ov: !document.querySelector(".brn-ov").hidden,
  }));
  check("163.6 กางคืนได้ทั้งสองแถบ", f3.wave && f3.ov, JSON.stringify(f3));
  await p.evaluate(() => {
    localStorage.removeItem("br-wave-fold");
    localStorage.removeItem("br-ov-fold");
  });
  // ไฟล์วิดีโอไม่ขึ้นรูปคลื่น
  await p.evaluate(() => {
    window.__fxOver = {};
  });
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 200);
  await nav(p, "บิตเรต");
  await wait(p, 300);
  await avDrop(p, MOVIE);
  await wait(p, 2500);
  const v = await p.evaluate(() => ({
    wave: !!document.querySelector("[data-brnwave]"),
    btn: !!document.querySelector("[data-brnwavefold]"),
    plot: !!document.querySelector("[data-brnplot]"),
  }));
  check("163.6 ไฟล์วิดีโอไม่ขึ้นรูปคลื่น และไม่มีปุ่มพับรูปคลื่น", v.plot && !v.wave && !v.btn, JSON.stringify(v));
};

/** 163.7 (เลข 46) เมนูคลิกขวาของโปรแกรม คลิกขวาที่หนังบนชั้นวางแล้วทำได้ทุกอย่างของเรื่องนั้น */
/** ข้อหลักของเมนูตามห้าพวก ดูหนัง ปก ข้อมูลไฟล์ ชื่อกับที่อยู่ไฟล์ (BUGS ข้อ 891) */
const ORDER = [
  "ดูใน Medikammer",
  "เปิดเล่นด้วยโปรแกรมที่ตั้งไว้",
  "เปิดเล่นด้วยโปรแกรมอื่น",
  "แยกเฟรม",
  "เปลี่ยนโปสเตอร์",
  "จับคู่รูปปก",
  "ตรวจไฟล์",
  "MediaInfo",
  "กราฟเสียง",
  "Bitrate",
  "เสียงและซับ",
  "เปลี่ยนชื่อ",
  "เปิดโฟลเดอร์",
];
const menuState = (p) =>
  p.evaluate(() => {
    const m = document.querySelector("[data-moviemenu]");
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return {
      name: m.dataset.moviemenu,
      items: [...m.querySelectorAll("[data-mm]")].map((b) => b.querySelector(".mm-lbl").textContent),
      ids: [...m.querySelectorAll("[data-mm]")].map((b) => b.dataset.mm),
      off: [...m.querySelectorAll("[data-mm].off")].map((b) => b.dataset.mm),
      stars: m.querySelector("[data-mmstars]")?.dataset.mmstars,
      focus: document.activeElement?.dataset?.mm ?? null,
      r: { l: r.left, t: r.top, rr: r.right, b: r.bottom },
      W: innerWidth,
      H: innerHeight,
    };
  });
T[7] = async (p, check) => {
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 500);
  // คลิกขวาที่ปกเรื่องแรก
  const first = await p.evaluate(() => {
    const b = document.querySelector(".book[data-mid]");
    const r = b.getBoundingClientRect();
    return { id: b.dataset.mid, name: b.dataset.movie, x: r.left + r.width / 2, y: r.top + 40 };
  });
  // ปุ่มในแผงขวาของเรื่องนั้น อ่านจากการคลิกซ้ายเปิดแผงก่อน แล้วปิดแผง (BUGS ข้อ 483)
  await p.mouse.click(first.x, first.y);
  await wait(p, 300);
  const panel = await p.evaluate(() =>
    [...document.querySelectorAll(".detail .actions .btn")].map((b) => b.innerText.trim()),
  );
  await click(p, "[data-detailclose]");
  await wait(p, 300);
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 300);
  const a = await menuState(p);
  // คลิกขวาเปิดแค่เมนู แผงรายละเอียดไฟล์ไม่ขึ้น (BUGS ข้อ 175.61 "คลิกขวาเเล้ว เเถบรายละเอียดไฟล์ไม่ควรขึ้นมา" · เดิมข้อนี้ตรวจว่าแผงเปิด ตกตั้งแต่รุ่นนั้น แก้ตาม BUGS ข้อ 483)
  const detailOpen = await p.evaluate(() => !!document.querySelector(".detail .actions .btn"));
  check(
    "163.7 175.61 คลิกขวาที่ปกขึ้นเมนูของเรื่องนั้น แผงรายละเอียดไฟล์ไม่เปิด",
    !!a && a.name === first.name && !detailOpen && panel.length > 0,
    JSON.stringify({ a: a?.name, first: first.name, detailOpen, panel: panel.length }),
  );
  // ปุ่มเล่นสามปุ่มของแผงขวา (ดูหนัง เล่นด้วย แยกเฟรม) ชื่อและลำดับไม่ตรงกับเมนู (ดูในชั้นหนัง แยกเฟรม เปิดเล่นด้วย…) ตั้งแต่รุ่น 0.11.0
  // พี่กันตอบ 30 พ.ย. 2569 "ไม่เป็นไร" (BUGS ข้อ 174.11) · ปุ่มที่เหลือยังต้องอยู่ในเมนูชื่อเดียวกัน ลำดับเป็นของเมนูเอง (ข้อ 891)
  const PLAY_BTNS = ["ดูหนัง", "เล่นด้วย", "แยกเฟรม"];
  const rest = panel.filter((t) => !PLAY_BTNS.includes(t));
  const inOrder =
    rest.length > 0 &&
    rest.every((t) => a.items.includes(t)) &&
    a.items.filter((t) => ORDER.includes(t)).join("|") === ORDER.join("|");
  check(
    "163.7 ปุ่มของแผงขวาอยู่ในเมนูครบ และเมนูเรียงเป็นพวก ดูหนัง ปก ข้อมูลไฟล์ ชื่อกับที่อยู่ไฟล์",
    inOrder,
    JSON.stringify({ menu: a.items, panel }),
  );
  check(
    "163.7 ใต้เส้นคั่นมีให้ดาว คัดลอกที่อยู่ไฟล์ คัดลอกชื่อเรื่อง",
    a.items.includes("คัดลอกที่อยู่ไฟล์") && a.items.includes("คัดลอกชื่อเรื่อง") && a.stars != null,
    JSON.stringify(a.items),
  );
  check(
    "163.7 เมนูอยู่ในจอทั้งหมด และโฟกัสอยู่ที่ข้อแรกของเมนู",
    a.r.l >= 0 && a.r.t >= 0 && a.r.rr <= a.W && a.r.b <= a.H && a.focus === a.ids[0],
    JSON.stringify(a),
  );
  // ลูกศรลงเลื่อนข้อ Esc ปิด
  await p.keyboard.press("ArrowDown");
  await wait(p, 80);
  const f2 = await p.evaluate(() => document.activeElement?.dataset?.mm);
  await p.keyboard.press("Escape");
  await wait(p, 200);
  check("163.7 ลูกศรลงเลื่อนไปข้อที่สองของเมนู Esc ปิดเมนู", f2 === a.ids[1] && !(await menuState(p)), String(f2));
  // คลิกขวาชิดขอบขวาล่าง เมนูกางกลับทางไม่ล้นจอ (คลิกขวาไม่เปิดแผงขวา ปกแถวบนชิดขอบขวาของหน้าต่างอยู่แล้ว)
  const last = await p.evaluate(() => {
    const bs = [...document.querySelectorAll(".book[data-mid]")].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.bottom < innerHeight - 40 && r.width > 0;
    });
    const b = bs[bs.length - 1];
    const r = b.getBoundingClientRect();
    return { x: Math.min(innerWidth - 12, r.right - 4), y: Math.min(innerHeight - 40, r.bottom - 4) };
  });
  await p.mouse.click(last.x, last.y, { button: "right" });
  await wait(p, 300);
  const e = await menuState(p);
  check(
    "163.7 คลิกขวาใกล้ขอบขวาล่าง เมนูกางไปทางซ้ายและขึ้นบน ไม่ล้นจอ",
    !!e && e.r.rr <= e.W && e.r.b <= e.H && e.r.rr <= last.x + 1,
    JSON.stringify({ e, last }),
  );
  // กดข้างนอกปิด
  await p.mouse.click(5, 300);
  await wait(p, 200);
  check("163.7 กดข้างนอกเมนูแล้วปิด", !(await menuState(p)), "");
  // ข้อทำงานจริง คัดลอกที่อยู่ไฟล์ลงที่เก็บของตัวตรวจ ไม่แตะคลิปบอร์ด
  await p.evaluate(() => {
    window.__shelfClipOut = [];
  });
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 250);
  await click(p, "[data-mm=copyPath]");
  await wait(p, 200);
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 250);
  await click(p, "[data-mm=copyName]");
  await wait(p, 200);
  const clip = await p.evaluate(() => window.__shelfClipOut);
  check(
    "163.7 คัดลอกที่อยู่ไฟล์กับชื่อเรื่องได้ค่าของเรื่องที่คลิกขวา",
    clip.length === 2 && /^D:\\.*\.mkv$/.test(clip[0]) && clip[1] === first.name,
    JSON.stringify(clip),
  );
  // ให้ดาวจากเมนู เรียกคำสั่งให้คะแนนของเรื่องนั้น
  await p.evaluate(() => {
    window.__rated = null;
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    (window.__fxOver ??= {}).set_rating = new AF(
      "a",
      "window.__rated = a; return await window.__fxOverBase.set_rating(a);",
    );
  });
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 250);
  await click(p, "[data-mmstar='4']");
  await wait(p, 200);
  const rated = await p.evaluate(() => window.__rated);
  check(
    "163.7 ให้ดาวจากเมนู ส่งคะแนน 4 ดาวของเรื่องนั้น",
    !!rated && rated.id === first.id && rated.stars === 4,
    JSON.stringify(rated),
  );
  // เปลี่ยนชื่อจากเมนู เปิดช่องเปลี่ยนชื่อในแผงขวา
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 250);
  await click(p, "[data-mm=rename]");
  await wait(p, 300);
  const ren = await p.evaluate(() => !!document.querySelector(".detail input"));
  check("163.7 เปลี่ยนชื่อจากเมนู เปิดช่องเปลี่ยนชื่อในแผงขวาของเรื่องนั้น", ren, "");
  await p.keyboard.press("Escape");
  await wait(p, 200);
  // ไปหน้าอื่นจากเมนู กราฟเสียงพาไปหน้ากราฟพร้อมไฟล์นี้
  await p.mouse.click(first.x, first.y, { button: "right" });
  await wait(p, 250);
  await click(p, "[data-mm=graph]");
  await wait(p, 800);
  const g = await p.evaluate(() => ({
    graph: !!document.querySelector("[data-graph]"),
    page: [...document.querySelectorAll("[data-navbar] button")]
      .find((b) => b.getAttribute("aria-current") === "page" || b.classList.contains("on"))
      ?.innerText.trim(),
  }));
  check("163.7 กราฟเสียงจากเมนู พาไปหน้ากราฟเสียง", g.graph, JSON.stringify(g));
  // แบบตาราง คลิกขวาที่แถวได้เมนูเดียวกัน
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 300);
  await clickText(p, "ตาราง");
  await wait(p, 500);
  const row = await p.evaluate(() => {
    const r = document.querySelector("tr[data-mid]").getBoundingClientRect();
    return { x: r.left + 200, y: r.top + r.height / 2 };
  });
  await p.mouse.click(row.x, row.y, { button: "right" });
  await wait(p, 300);
  const t = await menuState(p);
  check(
    "163.7 แบบตาราง คลิกขวาที่แถวขึ้นเมนูเดียวกัน",
    !!t && JSON.stringify(t.items) === JSON.stringify(a.items) && t.items.includes("Bitrate"),
    JSON.stringify(t?.items),
  );
  await p.keyboard.press("Escape");
  await clickText(p, "ภาพปก");
  await wait(p, 300);
  // คลิกขวาที่ที่ว่างของชั้นวาง ไม่มีเมนูของโปรแกรม
  await p.mouse.click(700, 140, { button: "right" });
  await wait(p, 200);
  check("163.7 คลิกขวาที่ไม่ใช่หนัง ไม่ขึ้นเมนูของหนัง", !(await menuState(p)), "");
};

/** 164.6 แถวล่างหน้ารูปคลื่น คำว่า จุดเสีย ไม่ทับกับ ขยายแนวตั้ง ทุกขนาดหน้าต่าง แถวไม่ล้นขวา */

export { menuState };
