// sets-1-2 · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { BASE, MOVIE, T, URL, click, clickText, mod, nav, over, overBoot, pick, text, wait } from "./helpers.mjs";

// ชุด 1 ----------------------------------------------------------------
T[37] = async (p, check) => {
  await p.evaluate(() =>
    [...document.querySelectorAll(".book")].find((b) => b.getAttribute("aria-label")?.includes("ปกจับคู่"))?.click(),
  );
  await p.waitForSelector("[data-link-remove]");
  await click(p, "[data-link-remove]");
  await wait(p, 300);
  const t = await text(p, ".dialog, [role=dialog]");
  check(
    "37 หน้าต่างถามก่อนเอาปกจับคู่ออกบอกสิ่งที่จะเกิด ไม่บอกว่าย้ายไปแล้ว",
    !!t && t.includes("จะย้ายลงถังขยะ") && !t.includes("ถังขยะแล้ว"),
    t,
  );
};
T[38] = async (p, check) => {
  const folders = [{ path: "D:\\หนัง", ok: true, count: 0, error: null }];
  await p.evaluate((f) => window.__emit("scan-finished", { movies: [], folders: f, scanning: false }), folders);
  await wait(p, 300);
  const t = await text(p, "[data-shelf-nomovies]");
  const go = await p.evaluate(() => !!document.querySelector("[data-shelf-nomovies-go]"));
  check(
    "38 โฟลเดอร์ไม่มีไฟล์หนัง ชั้นวางบอกเหตุพร้อมปุ่มไปตั้งค่าโฟลเดอร์และปุ่มอ่านใหม่",
    !!t && t.includes("ยังไม่มีไฟล์หนัง") && t.includes("อ่านโฟลเดอร์ใหม่") && go,
    t,
  );
  // BUGS ข้อ 318 พี่กันสั่ง "ปุ่มต้องอยู่ตรงกลาง" · ข้อความกับปุ่มอยู่กลางพื้นที่ชั้นวางทั้งแนวตั้งและแนวนอน ไม่มีแถบเลื่อน (วัดจริง 1280 × 800 เหนือ 294 ใต้ 314)
  const mid = await p.evaluate(() => {
    const w = document.querySelector(".shelfwrap").getBoundingClientRect(),
      n = document.querySelector("[data-shelf-nomovies]");
    const top = n.firstElementChild.getBoundingClientRect(),
      row = n.querySelector(".minirow").getBoundingClientRect(),
      s = document.querySelector(".shelfwrap");
    // มีการ์ดอยู่บน (ทำต่อจับคู่ปก เตือนไดรฟ์) วัดจากใต้การ์ดใบล่างสุด (BUGS ข้อ 361.2 · เดิมกล่องสูงเต็มชั้น การ์ดดันข้อความลงล่าง เหนือ 526 ใต้ 82 หน้าเลื่อน)
    const cards = [...s.children].filter((e) => e !== n),
      top0 = cards.length ? cards[cards.length - 1].getBoundingClientRect().bottom : w.top;
    return {
      cards: cards.length,
      above: Math.round(top.top - top0),
      below: Math.round(w.bottom - row.bottom),
      left: Math.round(row.left - w.left),
      right: Math.round(w.right - row.right),
      scroll: s.scrollHeight > s.clientHeight,
    };
  });
  check(
    "38 ข้อความกับปุ่มอยู่กลางพื้นที่ชั้นวางใต้การ์ด ไม่ชิดบน ไม่ดันลงล่าง หน้าไม่เลื่อน",
    Math.abs(mid.above - mid.below) <= 30 && Math.abs(mid.left - mid.right) <= 2 && mid.above > 100 && !mid.scroll,
    JSON.stringify(mid),
  );
  // ทุกโฟลเดอร์หาไม่เจอ มีการ์ดโฟลเดอร์หายบอกอยู่แล้ว ไม่ขึ้นซ้ำ
  await p.evaluate(() =>
    window.__emit("scan-finished", {
      movies: [],
      folders: [{ path: "E:\\ไม่มี", ok: false, count: 0, error: "หาไม่เจอ" }],
      scanning: false,
    }),
  );
  await wait(p, 300);
  const t2 = await text(p, "[data-shelf-nomovies]");
  check("38 ทุกโฟลเดอร์หาไม่เจอ ไม่ขึ้นคำว่าโฟลเดอร์ไม่มีหนังซ้อนกับการ์ดโฟลเดอร์หาย", t2 === null, t2);
  await p.evaluate((f) => window.__emit("scan-finished", { movies: [], folders: f, scanning: false }), folders);
  await wait(p, 300);
  // BUGS ข้อ 347 พี่กันสั่ง "ขอที่ว่างขนาดพอประมาณ เอาตรงกลางเลย" · แถบชื่อของชั้นวางมีที่ว่างให้ลากหน้าต่างระหว่างปุ่มโฟลเดอร์กับช่องค้นหา
  // กว้าง 30% ของช่องซ้าย อย่างน้อย 96 ไม่เกิน 200 สูงเต็มแถบชื่อ ติดป้ายลากหน้าต่าง ไม่ทับปุ่มโฟลเดอร์กับช่องค้นหา (วัดจริง 1280 × 800 กว้าง 124 สูง 33 หลังข้อ 348)
  // BUGS ข้อ 348 พี่กันสั่ง "ขยับปุ่มโฟลเด้อ ให้ตรงกับตัวแบ่งเมนุ" · เมนูซ้ายกางอยู่ ขอบซ้ายของปุ่มโฟลเดอร์ตรงขอบขวาของเมนูซ้าย (เส้นแบ่ง) พอดี (วัดจริง 200 กับ 200)
  const drag = await p.evaluate(() => {
    const t = document.querySelector("[data-shelfttl]"),
      d = t?.querySelector("[data-shelf-drag]");
    if (!t || !d) return null;
    const f = t.querySelector(".shelffolder").getBoundingClientRect(),
      s = t.querySelector(".search").getBoundingClientRect(),
      g = d.getBoundingClientRect(),
      bar = document.querySelector(".titlebar").getBoundingClientRect();
    const side = document.querySelector(".side").getBoundingClientRect(),
      mini = !!document.querySelector(".sidewrap.mini");
    return {
      w: Math.round(g.width),
      h: Math.round(g.height),
      barH: Math.round(bar.height),
      afterFolder: Math.round(g.left - f.right),
      beforeSearch: Math.round(s.left - g.right),
      attr: d.hasAttribute("data-tauri-drag-region"),
      folderLeft: Math.round(f.left),
      sideRight: Math.round(side.right),
      mini,
    };
  });
  check(
    "38 แถบชื่อมีที่ว่างลากหน้าต่าง 96 ถึง 200 จุดระหว่างปุ่มโฟลเดอร์กับช่องค้นหา",
    !!drag &&
      drag.attr &&
      drag.w >= 96 &&
      drag.w <= 200 &&
      drag.afterFolder >= 0 &&
      drag.beforeSearch >= 0 &&
      drag.beforeSearch <= 1 &&
      drag.h >= drag.barH - 2,
    JSON.stringify(drag),
  );
  check(
    // ไอคอนในปุ่มอยู่ 31 จุดจากเมนูซ้ายเท่าทุกหน้า ขอบปุ่มจึงห่าง 21 จุด (BUGS ข้อ 1482.1 · เดิมชิดเส้นแบ่ง)
    "38 ปุ่มโฟลเดอร์เริ่มห่างเมนูซ้าย 21 จุด ไอคอนตรงแนวเดียวกับทุกหน้า (เมนูกางอยู่)",
    !!drag && (drag.mini || drag.folderLeft - drag.sideRight === 21),
    JSON.stringify(drag),
  );
  // BUGS ข้อ 352 พี่กันสั่ง "ต้องยาวให้เท่ากัน" · เมนูที่กางจากปุ่มโฟลเดอร์กว้างเท่าปุ่มพอดี ไม่มีข้อไหนล้นออกนอกเมนู (วัดจริง 200–482 ทั้งคู่)
  // BUGS ข้อ 354 พี่กันสั่ง "ควรมี tooltip" · ชี้ข้อที่ชื่อถูกตัดแล้วขึ้นชื่อเต็ม ข้อที่ชื่อไม่ถูกตัดไม่มี tooltip
  await p.click("[data-shelffolder]");
  await wait(p, 400);
  const fm = await p.evaluate(() => {
    const b = document.querySelector("[data-shelffolder]").getBoundingClientRect(),
      m = document.querySelector("[data-shelffoldermenu]");
    if (!m) return null;
    const r = m.getBoundingClientRect();
    const items = [...m.querySelectorAll(".mm-item")].map((it) => {
      it.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      const l = it.querySelector(".mm-lbl");
      const cut = !!l && l.scrollWidth > l.clientWidth + 1;
      return { cut, title: it.title, label: l?.textContent ?? "", over: it.scrollWidth - it.clientWidth };
    });
    return { dl: Math.round(r.left - b.left), dr: Math.round(r.right - b.right), items };
  });
  check(
    "38 เมนูโฟลเดอร์กว้างเท่าปุ่มพอดี ไม่มีข้อล้น",
    !!fm && fm.dl === 0 && fm.dr === 0 && fm.items.every((x) => x.over <= 0),
    JSON.stringify(fm),
  );
  check(
    "38 ชื่อที่ถูกตัดในเมนูชี้แล้วมี tooltip ชื่อเต็ม ชื่อเต็มไม่มี tooltip",
    !!fm && fm.items.every((x) => (x.cut ? x.title === x.label : x.title === "")),
    JSON.stringify(fm?.items),
  );
  await p.keyboard.press("Escape");
  await wait(p, 200);
  // BUGS ข้อ 360.2 พี่กันทัก "มันไม่ควรขึ้นงี้" แล้วสั่ง "ไปลกความสูงพอ" · หน้าต่างสูง 800 ปุ่มสูง 34
  // เมนูมี 24 ปุ่มแล้ว (ตั้งแต่ระบบ encode) สูงเกินช่อง จึงเลื่อนได้ แต่ปุ่มของหน้าที่เปิดอยู่ต้องเห็นเต็มปุ่มเสมอ (BUGS ข้อ 1190)
  // ตอนพับ คำอังกฤษใต้ไอคอนไม่ทับไอคอน (ไอคอนจบก่อนกรอบคำ +1 จุดเผื่อช่องว่างบนของตัวอักษร)
  const navOf = () =>
    p.evaluate(() => {
      const l = document.querySelector(".navlist"),
        e = l?.children[1];
      if (!l || !e) return null;
      const r = e.getBoundingClientRect(),
        ic = e.querySelector("svg")?.getBoundingClientRect(),
        en = e.querySelector(".naven")?.getBoundingClientRect();
      return {
        n: l.children.length,
        sh: l.scrollHeight,
        ch: l.clientHeight,
        seen: (() => {
          const a = l.querySelector(".on")?.getBoundingClientRect(),
            b = l.getBoundingClientRect();
          return !!a && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
        })(),
        h: Math.round(r.height),
        win: innerHeight,
        mini: !!document.querySelector(".sidewrap.mini"),
        iconBottom: ic ? Math.round(ic.bottom - r.top) : null,
        enTop: en ? Math.round(en.top - r.top) : null,
      };
    });
  const nv = await navOf();
  check(
    "38 เมนูซ้ายตอนกาง ปุ่มของหน้าที่เปิดเห็นเต็มปุ่ม ปุ่มสูง 34 ที่หน้าต่าง 800",
    !!nv && nv.seen && (nv.win > 860 || nv.h === 34),
    JSON.stringify(nv),
  );
  await p.click(".navtoggle");
  await wait(p, 500);
  const nm = await navOf();
  check(
    "38 เมนูซ้ายตอนพับ ปุ่มของหน้าที่เปิดเห็นเต็มปุ่ม คำอังกฤษไม่ทับไอคอน",
    !!nm && nm.mini && nm.seen && nm.iconBottom != null && nm.enTop != null && nm.iconBottom <= nm.enTop + 1,
    JSON.stringify(nm),
  );
  await p.click(".navtoggle");
  await wait(p, 400);
};
T[39] = async (p, check) => {
  const name = await p.evaluate(
    () =>
      [...document.querySelectorAll(".book")].find((b) => b.getAttribute("aria-label")?.includes("ปกจับคู่"))?.dataset
        .movie,
  );
  const word = name.split(" (")[0];
  await p.fill("input[aria-label='ค้นหาชื่อหนัง']", word);
  await wait(p, 300);
  await click(p, "[data-shelf-tab=none]");
  await wait(p, 300);
  const t = await text(p, "[data-shelf-hidden]");
  check(
    "39 ค้นชื่อที่มีจริงแต่ตัวกรองปกซ่อน บอกว่าเจอกี่เรื่องแต่อยู่นอกตัวกรอง ไม่โทษคำค้น",
    !!t && t.includes(word) && /1 เรื่อง/.test(t) && t.includes("นอกตัวกรอง"),
    t,
  );
  await clickText(p, "ดูทั้งหมด");
  await wait(p, 300);
  const n = await p.evaluate(() => document.querySelectorAll(".book").length);
  check("39 ปุ่มดูทั้งหมดล้างตัวกรอง หนังที่ค้นขึ้นชั้น", n >= 1, n);
  await click(p, "[data-shelf-tab=none]");
  await wait(p, 300);
};
T[61] = async (p, check) => {
  const r = await mod(
    p,
    "/src/lib/status.ts",
    `
    const now = Date.now() / 1000, mk = (status, at) => ({ ext: "mkv", status, check: at ? { at } : null });
    return { legend: m.SHELF_LABEL.warn, due: m.labelOf(mk("ok", now - 40 * 86400), 30), un: m.labelOf(mk("unchecked"), 30),
      ch: m.labelOf(mk("changed", now), 30), part: m.labelOf(mk("partial", now), 30), ok: m.labelOf(mk("ok", now), 30) };`,
  );
  check(
    "61 ป้ายจุดเหลืองในแถบล่างนับเหตุถึงเวลาตรวจซ้ำด้วย",
    r.legend.includes("ถึงเวลาตรวจซ้ำ") && r.legend.includes("ยังไม่เคยตรวจ"),
    r.legend,
  );
  check(
    "61 ป้ายบนปกบอกเหตุของเรื่องนั้น ถึงเวลาตรวจซ้ำ ยังไม่เคยตรวจ ไฟล์เปลี่ยน ตรวจได้บางส่วน",
    r.due.includes("ถึงเวลาตรวจซ้ำ") &&
      r.un.includes("ยังไม่เคยตรวจ") &&
      r.ch.includes("เปลี่ยน") &&
      r.part.includes("บางส่วน") &&
      r.ok === "ไฟล์สมบูรณ์",
    JSON.stringify(r),
  );
  const bar = await p.evaluate(() => {
    const b = document.querySelector("[data-legend=warn]")?.parentElement;
    return b ? b.scrollWidth - b.clientWidth : -1;
  });
  check("61 แถบป้ายสีล่างชั้นวางไม่ล้นหลังป้ายยาวขึ้น", bar === 0, bar);
};
T[43] = async (p, check) => {
  await over(
    p,
    "poster_open",
    `const r = await window.__fxOverBase.poster_open(a); return { ...r, width: 1500, height: 1000, twoThree: false, aspect: "แนวนอน 3 : 2", crop: [0, 0, 1500, 1000] };`,
  );
  // การ์ดเลือกแบบปกขึ้นกับรูปที่ส่งมาจากปกจับคู่ (ไม่ได้ครอปเอง) · เริ่มจากปุ่มรวมเข้าไฟล์ของเรื่องที่มีปกจับคู่บนชั้นวาง
  await p.evaluate(() =>
    [...document.querySelectorAll(".book")].find((b) => b.getAttribute("aria-label")?.includes("ปกจับคู่"))?.click(),
  );
  await p.waitForSelector("[data-link-merge]");
  await click(p, "[data-link-merge]");
  await p.waitForSelector("[data-not23]", { timeout: 8000 });
  await wait(p, 300);
  await over(
    p,
    "poster_render",
    `await new Promise((ok) => setTimeout(ok, 1500)); return await window.__fxOverBase.poster_render(a);`,
  );
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-not23] .seg button")].find((b) => b.innerText.includes("เติมขอบ"))?.click(),
  );
  await wait(p, 200);
  const mid = await p.evaluate(() => {
    const b = document.querySelector("[data-start]");
    return { dis: b.getAttribute("aria-disabled"), title: b.title };
  });
  check(
    "43 ระหว่างทำรูปแบบใหม่ ปุ่มเริ่มกดไม่ได้พร้อมเหตุผล",
    mid.dis === "true" && mid.title === "รอทำรูปให้เสร็จก่อน",
    JSON.stringify(mid),
  );
  await wait(p, 1800);
  const after = await p.evaluate(() => document.querySelector("[data-start]").title);
  check("43 ทำรูปเสร็จ เหตุผลรอทำรูปหายไป", after !== "รอทำรูปให้เสร็จก่อน", after);
};
T[45] = async (p, check) => {
  await nav(p, "ใส่โปสเตอร์");
  await wait(p, 300);
  await pick(p, "D:\\รูปปก\\รูปไม่มีนามสกุล");
  await click(p, "[data-drop=poster]");
  await wait(p, 400);
  const t = await text(p, "[data-drop=poster]");
  check(
    "45 รูปไม่มีนามสกุล ขึ้นเป็นประโยค ไม่มีเครื่องหมายคำถามแทนคำ",
    !!t && t.includes("ไฟล์ที่ไม่มีนามสกุลใช้ไม่ได้") && !t.includes(".?"),
    t,
  );
};

// ชุด 2 ----------------------------------------------------------------
/** หน้าใส่โปสเตอร์ ใส่หนังกับรูปแล้วหน้าครอปเปิดเอง */
const posterWithImage = async (p, img = "D:\\รูปปก\\ตัวอย่าง.jpg") => {
  await nav(p, "ใส่โปสเตอร์");
  await wait(p, 300);
  await pick(p, MOVIE);
  await click(p, "[data-drop=movie]");
  await wait(p, 800);
  await pick(p, img);
  await click(p, "[data-drop=poster]");
  await p.waitForSelector("[data-use]");
  await wait(p, 300);
};
/** เรื่องแรกที่มีปกจับคู่บนชั้นวาง แก้ค่าปกจับคู่ได้ก่อนกดรวมเข้าไฟล์ */
const linkedMerge = async (p, geo) => {
  if (geo)
    await p.evaluate(async (g) => {
      const name = [...document.querySelectorAll(".book")].find((b) => b.getAttribute("aria-label")?.includes("ปกจับคู่"))
        ?.dataset.movie;
      const lib = await window.__TAURI_INTERNALS__.invoke("get_library");
      const m = lib.movies.find((x) => x.name === name);
      window.__emit("movie-updated", { ...m, linked: m.linked.map((c) => ({ ...c, geo: g })) });
    }, geo);
  await wait(p, 200);
  await p.evaluate(() =>
    [...document.querySelectorAll(".book")].find((b) => b.getAttribute("aria-label")?.includes("ปกจับคู่"))?.click(),
  );
  await p.waitForSelector("[data-link-merge]");
  await click(p, "[data-link-merge]");
  await wait(p, 1200);
};
const GEO = { rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1000, h: 1500, pad: "#000000", tilt: 0, aspect: "" };
T[52] = async (p, check) => {
  await posterWithImage(p);
  await p.evaluate(() =>
    [...document.querySelectorAll(".dlg .seg button")].find((b) => b.innerText.includes("ปกนอน 16 : 9"))?.click(),
  );
  await wait(p, 300);
  await click(p, "[data-use]");
  await wait(p, 800);
  const t = await text(p, ".ppmode");
  check(
    "52 รูป 2 : 3 ที่ครอปเป็นปกนอน การ์ดบอกว่าครอปเป็นปกนอน ไม่ใช่สัดส่วน 2 : 3 พอดีปก",
    t?.includes("ปกนอน 16 : 9") && !t.includes("พอดีปก"),
    t,
  );
};
T[53] = async (p, check) => {
  await linkedMerge(p, { ...GEO, tilt: Number(process.env.TILT ?? 3) });
  await clickText(p, "ครอป/แปลงรูป");
  await p.waitForSelector("[data-use]");
  await wait(p, 300);
  const r = await p.evaluate(() => {
    const b = document.querySelector(".dlg");
    const body = b?.querySelector(".dlg-body") ?? b;
    return {
      tilt: !!document.querySelector("[data-tilt]"),
      val: document.querySelector("[data-tilt-val]")?.textContent,
      over: body ? body.scrollHeight - body.clientHeight : -1,
      wover: b ? b.getBoundingClientRect().bottom - window.innerHeight : 0,
    };
  });
  check("53 รูปจากปกจับคู่ที่เอียงไว้ หน้าครอปของหน้าใส่โปสเตอร์มีแถบปรับเอียงบอก +3°", r.tilt && r.val === "+3°", JSON.stringify(r));
  check("53 แถบที่เพิ่มไม่ดันหน้าต่างครอปล้นจอหรือต้องเลื่อน", r.over <= 0 && r.wover <= 0, JSON.stringify(r));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ข้อ-53-เอียง.png` });
  await clickText(p, "ยกเลิก");
  await wait(p, 300);
  await p.goto(URL);
  await p.waitForSelector("[data-navbar]");
  await wait(p, 1500);
  await posterWithImage(p);
  const none = await p.evaluate(() => !!document.querySelector("[data-tilt]"));
  check("53 รูปที่ไม่เอียง หน้าใส่โปสเตอร์ไม่มีแถบปรับเอียงเหมือนเดิม", !none, none);
};
T[54] = async (p, check) => {
  await posterWithImage(p);
  await click(p, "[data-use]");
  await wait(p, 800);
  const before = await p.evaluate(() => document.querySelector("[data-start]").title);
  await p.evaluate(() => {
    // กรอบการ์ดเป็น display: contents ไม่มีขนาดของตัวเอง ใช้รูปข้างใน
    const r = document.querySelector("[data-drop=poster] img").getBoundingClientRect();
    window.__emit("tauri://drag-drop", {
      paths: ["D:\\รูปปก\\ไฟล์เสีย.txt"],
      position: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
    });
  });
  await wait(p, 500);
  const r = await p.evaluate(() => {
    const b = document.querySelector("[data-start]");
    return { dis: b.getAttribute("aria-disabled"), title: b.title };
  });
  check(
    "54 รูปใหม่ใช้ไม่ได้ การ์ดรูปแดง ปุ่มเริ่มกดไม่ได้พร้อมเหตุผล ไม่แนบรูปเดิมเงียบ ๆ",
    before === "" && r.dis === "true" && r.title.includes("รูปล่าสุดใช้ไม่ได้"),
    JSON.stringify({ before, ...r }),
  );
};
T[57] = async (p, check) => {
  await posterWithImage(p);
  await p.evaluate(() =>
    [...document.querySelectorAll(".dlg .seg button")].find((b) => b.innerText.includes("เติมขอบ"))?.click(),
  );
  await wait(p, 300);
  await click(p, "[data-pad-custom]");
  await p.waitForSelector("[data-pad-paste]");
  await over(p, "clipboard_text", `return "ข้อความอื่นที่ไม่ใช่รหัสสี";`);
  await click(p, "[data-pad-paste]");
  await wait(p, 300);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ข้อ-57-วางไม่ได้.png` });
  const r = await p.evaluate(() => {
    const b = document.querySelector("[data-pad-paste]");
    return { bad: b.dataset.bad, label: b.getAttribute("aria-label"), color: getComputedStyle(b).color };
  });
  check(
    "57 วางรหัสสีไม่สำเร็จ ปุ่มเปลี่ยนหน้าตาและบอกว่าคลิปบอร์ดไม่มีรหัสสี",
    r.bad === "true" && r.label === "คลิปบอร์ดไม่มีรหัสสี",
    JSON.stringify(r),
  );
  await wait(p, 2000);
  const back = await p.evaluate(() => document.querySelector("[data-pad-paste]").getAttribute("aria-label"));
  check("57 ผ่านไปสองวินาทีปุ่มกลับเป็นวางรหัสสี", back === "วางรหัสสี", back);
};
T[71] = async (p, check) => {
  const src = await (await fetch(`${BASE}/src/components/closeguard/PairsAsk.tsx?raw`)).text();
  check(
    "71 หน้าต่างกันปิดบอกว่าจำทุกคู่ที่รออยู่ ทั้งที่ติ๊กและไม่ได้ติ๊ก",
    src.includes("จำทุกคู่ที่รออยู่ ทั้งที่ติ๊กและไม่ได้ติ๊ก") && !src.includes("จำคู่ที่ติ๊กไว้"),
  );
};
T[75] = async (p, check) => {
  const count = () =>
    p.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.innerText.includes("เฉพาะเรื่องที่ยังไม่มีปก"));
      return b ? Number(b.innerText.replace(/[^\d]/g, "")) : null;
    });
  await overBoot(p, "link_state", `return { rows: [], imageFolders: [], loose: [], scope: "nocover", waiting: 0 };`);
  await nav(p, "จับคู่ปก");
  await wait(p, 500);
  const n0 = await count();
  await p.evaluate(async () => {
    const lib = await window.__TAURI_INTERNALS__.invoke("get_library");
    const m = lib.movies.find((x) => !x.hasCover && !x.linked?.length);
    window.__emit("movie-updated", { ...m, missing: true });
  });
  await wait(p, 300);
  const n1 = await count();
  check("75 ปุ่มเฉพาะเรื่องที่ยังไม่มีปกไม่นับเรื่องที่ไดรฟ์ถอดออกอยู่ เหมือนตัวจับคู่", n0 > 0 && n1 === n0 - 1, `${n0} → ${n1}`);
};

export { posterWithImage, linkedMerge, GEO };
