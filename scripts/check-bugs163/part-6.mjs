// part-6 · ส่วนหนึ่งของ check-bugs163.mjs บรรทัด 1197 ถึง 1525 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { SONG, T, click, graphOpen, nav, wait } from "./part-1.mjs";
import { ctxState, snap } from "./part-5.mjs";

T[95] = async (p, check) => {
  await p.evaluate(() => {
    localStorage.removeItem("ms.ctxHidden");
    window.__shelfClipOut = [];
  });
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 400);
  const books = await p.evaluate(() =>
    [...document.querySelectorAll(".book[data-mid]")].slice(0, 3).map((b) => {
      const r = b.getBoundingClientRect();
      return { id: b.dataset.mid, name: b.dataset.movie, x: r.left + r.width / 2, y: r.top + 40 };
    }),
  );
  // ① เปิดเล่นด้วยโปรแกรมอื่น เป็นเมนูย่อย กดแล้วกางรายชื่อโปรแกรม เลือกแล้วส่งที่อยู่โปรแกรมไปฝั่ง Rust
  await p.mouse.click(books[0].x, books[0].y, { button: "right" });
  await wait(p, 500);
  await click(p, "[data-mm=playWith]");
  await wait(p, 200);
  // เมนูย่อยกางเป็นกล่องแยกข้างเมนูหลัก ([data-mmfly] อยู่นอก [data-ctxmenu]) ตั้งแต่เมนูย่อยแบบกล่องข้าง (BUGS ข้อ 493.2 แก้ตัวตรวจให้ตรงของปัจจุบัน)
  const subs = await p.evaluate(() =>
    [...document.querySelectorAll('[data-mmfly="playWith"] .mm-item.sub')].map((b) => b.dataset.mm),
  );
  check(
    "164.5 เปิดเล่นด้วยโปรแกรมอื่นกางเป็นเมนูย่อย มีโปรแกรมที่ไม่ใช่ตัวหลักของเครื่อง",
    subs.length >= 1 && subs.every((x) => x.startsWith("with:")),
    JSON.stringify(subs),
  );
  await snap(p, "164-5-ชั้นวาง-เมนูย่อย");
  await click(p, ".mm-item.sub");
  await wait(p, 200);
  const pw = await p.evaluate(() => window.__playedWith);
  check(
    "164.5 เลือกโปรแกรมจากเมนูย่อย ส่งไฟล์กับที่อยู่โปรแกรมไปเปิดเล่น",
    !!pw && /\.mkv$/i.test(pw.path) && /\.exe$/i.test(pw.player),
    JSON.stringify(pw),
  );
  // ② เลือกหลายเรื่อง Ctrl คลิก แล้วคลิกขวาได้เมนูของหลายเรื่อง
  // คลิกขวาไม่เปิดแผงขวาแล้ว (BUGS ข้อ 175.61) คลิกซ้ายเรื่องแรกเปิดแผงก่อน แล้ว Ctrl คลิกอีกสองเรื่อง นับรวมเรื่องที่เปิดแผงอยู่เป็นสาม (BUGS ข้อ 493.2)
  await p.keyboard.press("Escape");
  await wait(p, 150);
  await p.mouse.click(books[0].x, books[0].y);
  await wait(p, 300);
  await p.keyboard.down("Control");
  await p.mouse.click(books[1].x, books[1].y);
  await p.mouse.click(books[2].x, books[2].y);
  await p.keyboard.up("Control");
  await wait(p, 200);
  const nMulti = await p.evaluate(() => document.querySelectorAll(".book.multi").length);
  check("164.5 กด Ctrl ค้างแล้วคลิก เลือกหลายเรื่องมีกรอบเส้นประ (นับเรื่องที่เปิดแผงขวาอยู่ด้วย)", nMulti === 3, String(nMulti));
  await p.mouse.click(books[2].x, books[2].y, { button: "right" });
  await wait(p, 300);
  const mm = await p.evaluate(() => document.querySelector("[data-multimenu]")?.dataset.multimenu);
  await snap(p, "164-5-หลายเรื่อง");
  await click(p, "[data-mm=copyName]");
  await wait(p, 200);
  const clipM = await p.evaluate(() => window.__shelfClipOut.slice(-1)[0] ?? "");
  check(
    "164.5 คลิกขวาที่เรื่องที่เลือกไว้ได้เมนูของ 3 เรื่อง คัดลอกชื่อได้ครบสามบรรทัด",
    mm === "3" && clipM.split("\n").length === 3,
    JSON.stringify({ mm, clipM }),
  );
  await p.keyboard.press("Escape");
  await wait(p, 200);
  check("164.5 Esc เลิกเลือกหลายเรื่อง", await p.evaluate(() => document.querySelectorAll(".book.multi").length === 0), "");
  // ③ หน้าตั้งค่าหัวข้อเมนูคลิกขวา ซ่อนข้อแล้วเมนูไม่ขึ้นข้อนั้น
  await nav(p, "ตั้งค่า");
  await wait(p, 400);
  await p.evaluate(() =>
    [...document.querySelectorAll("button,a,li")]
      .filter((x) => !x.closest("[data-navbar]"))
      .find((x) => x.textContent.trim() === "เมนูคลิกขวา")
      ?.click(),
  );
  await wait(p, 400);
  const sets = await p.evaluate(() => [...document.querySelectorAll("[data-ctxset]")].map((x) => x.dataset.ctxset));
  // รายชื่อเมนูเอาจากทะเบียนกลาง เพิ่มเมนูใหม่แล้วตัวตรวจตามเอง
  const menuIds = await p.evaluate(async () => (await import("/src/lib/ctxMenus.ts")).MENUS.map((m) => m.id));
  check(
    "164.5 หัวข้อเมนูคลิกขวามีทุกเมนู ชั้นวาง หลายเรื่อง เปิดล่าสุด คิวแปลง หน้าตรวจไฟล์ ตารางจับคู่ปก หน้าดูหนัง หน้าเฟรม ครบตามทะเบียน",
    sets.join() === menuIds.join() /* รุ่น 0.11.3 เพิ่ม rangePeek detailFrames (1 ธ.ค.) gallery (BUGS ข้อ 202.2) */,
    JSON.stringify(sets),
  );
  // ตัวอย่างเมนูข้างรายการติ๊ก (BUGS ข้อ 203.54) ทุกเมนูมีตัวอย่าง ข้อตรงกับช่องติ๊กเรียงเดียวกัน ทุกข้อมีไอคอน ยกเว้นแถวดาว กับเลิกเลือก ข้ามเรื่องนี้ ที่เมนูจริงไม่มีไอคอน
  // วางนิ่งในการ์ดทางขวาของช่องติ๊ก ไม่ล้นการ์ด ไม่ทับช่องติ๊ก ไม่รับเมาส์
  const prev = await p.evaluate(() =>
    [...document.querySelectorAll("[data-ctxset]")].map((s) => {
      const pv = s.querySelector("[data-ctxpreview]"),
        g = s.querySelector(".ctxgrid"),
        card = s.closest("[data-setcard]");
      const ticks = [...new Set([...s.querySelectorAll("[data-ctxitem]")].map((b) => b.dataset.ctxitem.split(":")[1]))];
      if (!pv) return { id: s.dataset.ctxset, none: true };
      // ตัวอย่างคือชิ้นเมนูจริงในโหมดตัวอย่าง กดได้แบบของจริง (BUGS ข้อ 286 286.1) จึงไม่ตรวจว่าไม่รับเมาส์แล้ว ตรวจกล่องเมนู .mm-demo ว่าวางนิ่งในหน้า
      // ข้อในตัวอย่างต้องมีช่องติ๊กและเรียงตามช่องติ๊ก ช่องติ๊กมีข้อที่ขึ้นเฉพาะบางเรื่องเพิ่มได้ (คลังหนังผู้ใหญ่ ปกจับคู่) ให้ดาวเป็นแถวดาวไม่มี data-mm (BUGS ข้อ 493.2)
      const mmBox = pv.querySelector(".mm-demo") ?? pv;
      const r = mmBox.getBoundingClientRect(),
        gr = g.getBoundingClientRect(),
        cr = card.getBoundingClientRect(),
        cs = getComputedStyle(mmBox);
      const items = [...pv.querySelectorAll("[data-mm]")].map((x) => x.dataset.mm);
      const sub = ticks.filter((t) => items.includes(t));
      const noIcon = [...pv.querySelectorAll(".mm-item")]
        .filter((x) => !x.querySelector(".mm-ic svg") && !["clear", "skip"].includes(x.dataset.mm))
        .map((x) => x.dataset.mm); // เลิกเลือก ข้ามเรื่องนี้ เมนูจริงไม่มีไอคอน
      return {
        id: s.dataset.ctxset,
        same: items.every((x) => ticks.includes(x)) && sub.join() === items.join(),
        noIcon,
        right: r.left >= gr.right,
        inCard: r.right <= cr.right + 0.5,
        pos: cs.position,
        head: pv.querySelector(".mm-head")?.textContent,
      };
    }),
  );
  const bad = prev.filter((x) => x.none || !x.same || x.noIcon.length || !x.right || !x.inCard || x.pos !== "static");
  check(
    "203.54 หน้าตั้งค่าเมนูคลิกขวา ทุกเมนูมีตัวอย่างข้างช่องติ๊ก ข้อเรียงตรงกับช่องติ๊ก ทุกข้อมีไอคอน วางนิ่งในการ์ด",
    prev.length === menuIds.length && bad.length === 0,
    JSON.stringify(bad.length ? bad : prev.map((x) => x.id)),
  );
  // เส้นแบ่งระหว่างแต่ละเมนู เมนูแรกไม่มีเส้น เมนูถัดไปมีเส้น 1 จุดด้านบน (203.54.2)
  const seps = await p.evaluate(() =>
    [...document.querySelectorAll("[data-ctxset]")].map((x) => getComputedStyle(x).borderTopWidth),
  );
  check(
    "203.54.2 เส้นแบ่งระหว่างแต่ละเมนูในหัวข้อเมนูคลิกขวา",
    seps[0] === "0px" && seps.slice(1).every((w) => w === "1px"),
    JSON.stringify(seps),
  );
  // ชื่อข้อในตัวอย่างไม่มีวงเล็บ เมนูจริงไม่มี หมายเหตุอยู่นอกเมนูทางซ้าย ลูกศรชี้ตรงแถวข้อนั้น (203.54.1)
  const notes = await p.evaluate(() => ({
    paren: [...document.querySelectorAll("[data-ctxpreview] .mm-lbl")]
      .map((x) => x.textContent)
      .filter((t) => /[()]/.test(t)),
    n: [...document.querySelectorAll("[data-ctxnote]")].map((nt) => {
      const pv =
          nt.closest("[data-ctxpreview]") ??
          nt.parentElement.querySelector("[data-ctxpreview]") /* หมายเหตุอยู่ในกล่องตัวอย่างเดียวกัน (BUGS ข้อ 493.2) */,
        it = pv.querySelector(`[data-mm="${nt.dataset.ctxnote}"]`),
        r = nt.getBoundingClientRect(),
        ir = it.getBoundingClientRect(),
        pr = (pv.querySelector(".mm-demo") ?? pv).getBoundingClientRect();
      return {
        id: nt.dataset.ctxnote,
        row: Math.abs((r.top + r.bottom) / 2 - (ir.top + ir.bottom) / 2) < 3,
        out: r.right <= pr.left,
        arrow: !!nt.querySelector("svg"),
        t: nt.textContent,
      };
    }),
  }));
  // หมายเหตุมีทุกข้อที่ทะเบียนเขียน note ไว้และข้อนั้นขึ้นในตัวอย่าง เดิมมีสองข้อ ตอนนี้มีปกเดิม ย้ายคลัง ฯลฯ เพิ่ม (BUGS ข้อ 493.2)
  check(
    "203.54.1 ตัวอย่างเมนูไม่มีวงเล็บในชื่อข้อ หมายเหตุทุกข้ออยู่นอกเมนูทางซ้าย ลูกศรชี้ตรงแถว",
    notes.paren.length === 0 && notes.n.length >= 2 && notes.n.every((x) => x.row && x.out && x.arrow),
    JSON.stringify(notes),
  );
  await click(p, '[data-ctxitem="shelf:copyName"]');
  await wait(p, 150);
  const pvHid = await p.evaluate(() =>
    [...document.querySelectorAll('[data-ctxpreview="shelf"] [data-mm]')].map((x) => x.dataset.mm),
  );
  check(
    "203.54 ติ๊กออกแล้วข้อนั้นหายจากตัวอย่างทันที ข้ออื่นยังอยู่",
    !pvHid.includes("copyName") && pvHid.includes("copyPath"),
    JSON.stringify(pvHid),
  );
  await snap(p, "164-5-หน้าตั้งค่า");
  const saved = await p.evaluate(() => localStorage.getItem("ms.ctxHidden"));
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 300);
  await p.mouse.click(books[0].x, books[0].y, { button: "right" });
  await wait(p, 300);
  const hid = await ctxState(p);
  check(
    "164.5 ติ๊กออกในหน้าตั้งค่าแล้ว ข้อคัดลอกชื่อเรื่องไม่ขึ้นในเมนูของชั้นวาง และจำไว้",
    !!hid && !hid.items.includes("copyName") && hid.items.includes("copyPath") && (saved ?? "").includes("copyName"),
    JSON.stringify({ hid, saved }),
  );
  await p.keyboard.press("Escape");
  await nav(p, "ตั้งค่า");
  await wait(p, 300);
  await click(p, "[data-ctx-reset]");
  await wait(p, 150);
  check(
    "164.5 ปุ่มแสดงทุกข้อ ล้างที่ซ่อนไว้ แล้วปุ่มกลับเป็นกดไม่ได้",
    await p.evaluate(
      () =>
        localStorage.getItem("ms.ctxHidden") == null &&
        document.querySelector("[data-ctx-reset]").getAttribute("aria-disabled") === "true",
    ),
    "",
  );
  // หน้าตั้งค่าใส่โปสเตอร์ แถบคุณภาพ JPG เลื่อนทีละ 5 มีขีดบอกขั้นหกขีด พิมพ์เลขเองได้ 50 ถึง 100 (BUGS ข้อ 203.72)
  await nav(p, "ตั้งค่า");
  await wait(p, 300);
  await click(p, "[data-setnav=poster]");
  await wait(p, 300);
  const jq = await p.evaluate(() => {
    const r = document.querySelector('[role=slider][aria-label="คุณภาพ JPG"]');
    const inp = document.querySelector('[data-jpgq="1"] .qnum input');
    return {
      ticks: [...r.querySelectorAll("[data-rtick]")].map((t) => t.dataset.rtick).join(),
      v: r.getAttribute("aria-valuenow"),
      inp: inp?.value,
    };
  });
  await p.focus('[role=slider][aria-label="คุณภาพ JPG"]');
  await p.keyboard.press("ArrowRight");
  await wait(p, 200);
  const jqStep = await p.evaluate(() =>
    document.querySelector('[role=slider][aria-label="คุณภาพ JPG"]').getAttribute("aria-valuenow"),
  );
  await p.click('[data-jpgq="1"] .qnum input');
  await p.keyboard.type("62");
  await wait(p, 200);
  const jq62 = await p.evaluate(() => ({
    v: document.querySelector('[role=slider][aria-label="คุณภาพ JPG"]').getAttribute("aria-valuenow"),
    inp: document.querySelector('[data-jpgq="1"] .qnum input').value,
  }));
  await p.click('[data-jpgq="1"] .qnum input');
  await p.keyboard.type("40");
  await p.keyboard.press("Enter");
  await wait(p, 200);
  const jq40 = await p.evaluate(() => ({
    v: document.querySelector('[role=slider][aria-label="คุณภาพ JPG"]').getAttribute("aria-valuenow"),
    inp: document.querySelector('[data-jpgq="1"] .qnum input').value,
  }));
  check(
    "203.72 แถบคุณภาพ JPG มีขีดบอกขั้น 50 ถึง 100 ทุก 10 ช่องพิมพ์ตรงค่าแถบ ลูกศรขวาเลื่อนทีละ 5",
    jq.ticks === "50,60,70,80,90,100" &&
      jq.inp === jq.v &&
      Number(jqStep) === Math.min(100, Math.round(Number(jq.v) / 5) * 5 + 5),
    JSON.stringify({ jq, jqStep }),
  );
  check(
    "203.72 พิมพ์ 62 แถบไปที่ 62 · พิมพ์ 40 (ต่ำกว่า 50) ไม่รับ กด Enter แล้วช่องกลับเป็นค่าเดิม",
    jq62.v === "62" && jq62.inp === "62" && jq40.v === "62" && jq40.inp === "62",
    JSON.stringify({ jq62, jq40 }),
  );
  // ④ หน้าตรวจไฟล์ คลิกขวาที่แถว
  await nav(p, "ตรวจไฟล์");
  await wait(p, 500);
  const row = await p.evaluate(() => {
    const r = document.querySelector("[data-ckrow]").getBoundingClientRect();
    return { x: r.left + 260, y: r.top + r.height / 2 };
  });
  await p.mouse.click(row.x, row.y, { button: "right" });
  await wait(p, 300);
  const ck = await ctxState(p);
  await snap(p, "164-5-หน้าตรวจไฟล์");
  check(
    "164.5 หน้าตรวจไฟล์ คลิกขวาที่แถวได้เมนู ตรวจเร็ว ตรวจละเอียด เปิดเล่น กราฟเสียง MediaInfo เปิดโฟลเดอร์ คัดลอก",
    !!ck &&
      ck.menu === "checkRow" &&
      ["quick", "full", "play", "graph", "info", "reveal", "copyPath"].every((x) => ck.items.includes(x)),
    JSON.stringify(ck),
  );
  await p.keyboard.press("Escape");
  // ⑤ หน้ากราฟเสียง รายการเปิดล่าสุด
  await graphOpen(p, SONG);
  await click(p, "[data-graphhome]");
  await wait(p, 500);
  const rr = await p.evaluate(() => {
    const r = document.querySelector("[data-recentrow]")?.getBoundingClientRect();
    return r ? { x: r.left + 80, y: r.top + r.height / 2 } : null;
  });
  if (rr) {
    await p.mouse.click(rr.x, rr.y, { button: "right" });
    await wait(p, 300);
  }
  const rc = await ctxState(p);
  await snap(p, "164-5-เปิดล่าสุด");
  check(
    "164.5 รายการเปิดล่าสุดของหน้ากราฟ คลิกขวาได้เมนู ดูกราฟ Bitrate ใส่คิวแปลง เปิดโฟลเดอร์ คัดลอก เอาออก",
    !!rc &&
      rc.menu === "recent" &&
      ["open", "convert", "reveal", "copyPath", "forget"].every((x) => rc.items.includes(x)),
    JSON.stringify(rc),
  );
  // ใส่คิวแปลงจากเมนู แล้วคลิกขวาที่แถวในคิว
  await click(p, "[data-mm=convert]");
  await wait(p, 700);
  const qr = await p.evaluate(() => {
    const r = document.querySelector(".cqrow[data-qrow]")?.getBoundingClientRect();
    return r ? { x: r.left + 60, y: r.top + 20 } : null;
  });
  if (qr) {
    await p.mouse.click(qr.x, qr.y, { button: "right" });
    await wait(p, 300);
  }
  const qc = await ctxState(p);
  await snap(p, "164-5-คิวแปลง");
  check(
    "164.5 ใส่คิวแปลงจากเมนูได้ แล้วคลิกขวาที่แถวในคิวได้เมนู ไฟล์ยังไม่แปลงข้อดูไฟล์ใหม่กดไม่ได้",
    !!qc &&
      qc.menu === "queue" &&
      qc.off.includes("graphOut") &&
      qc.off.includes("compare") &&
      !qc.off.includes("graphSrc"),
    JSON.stringify(qc),
  );
  await click(p, "[data-mm=remove]");
  await wait(p, 300);
  check("164.5 เอาออกจากคิวจากเมนูได้", await p.evaluate(() => !document.querySelector(".cqrow[data-qrow]")), "");
  // ⑥ ตารางจับคู่ปก
  await nav(p, "จับคู่ปก");
  await wait(p, 800);
  const lr = await p.evaluate(() => {
    const r = document.querySelector("[data-link-row] .lname")?.getBoundingClientRect();
    return r ? { x: r.left + 20, y: r.top + r.height / 2 } : null;
  });
  if (lr) {
    await p.mouse.click(lr.x, lr.y, { button: "right" });
    await wait(p, 300);
  }
  const lc = await ctxState(p);
  await snap(p, "164-5-จับคู่ปก");
  check(
    "164.5 ตารางจับคู่ปก คลิกขวาที่แถวได้เมนู ยืนยัน ครอป เปลี่ยนรูป ข้าม เปิดโฟลเดอร์ คัดลอก",
    !!lc &&
      lc.menu === "linkRow" &&
      ["confirm", "crop", "change", "skip", "reveal", "copyPath", "copyImg"].every((x) => lc.items.includes(x)),
    JSON.stringify({ lc, lr }),
  );
  await p.keyboard.press("Escape");
};

/** 164.7 (ROADMAP ข้อ 39.2) ครอปใหม่ เปลี่ยนรูป เอาปกออก ของปกจับคู่ ในเมนูคลิกขวาของชั้นวาง */
