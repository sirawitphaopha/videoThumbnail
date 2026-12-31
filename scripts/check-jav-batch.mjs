// หน้าต่างดึงข้อมูลจากรหัส ขนาด ชื่อไฟล์ ความคืบหน้า ปุ่มหยุดดึง (BUGS ข้อ 580 ถึง 580.6 · src/pages/shelf/JavBatchDialog.tsx)
// ชุดข้อ 584 ข้อความดึงไม่สำเร็จ ชื่อสี่บรรทัด ป้ายรุ่นสี การ์ดสามช่อง ปกใหญ่ ภาพลอย ปุ่มดึง หาชื่อนักแสดง เมนูคลิกขวาช่องรหัส Uncensored หน้าต่างตั้งค่าปก หน้าต่างเปิดเว็บ
// ระบบจำลองหน้าโปรแกรม เรื่องตัวอย่าง 8 เรื่องชื่อยาว ตัวดึงจำลองหน่วงเรื่องละ 700 มิลลิวินาที ลองที่จอ 1920 × 1032 กับหน้าต่าง 1280 × 800
// node scripts/check-jav-batch.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิดเอง
// แบ่งเป็นส่วนในโฟลเดอร์ check-jav-batch/ (BUGS ข้อ 936) part-1
import { check, open, results, vite } from "./check-jav-batch/part-1.mjs";

// ---------- ชุดข้อ 584 จอ 1920 ----------
{
  // จอสูงพอให้แปดแถววาดครบ ตารางวาดเฉพาะแถวใกล้จอ (BUGS ข้อ 1424.1)
  const { b, p, errs } = await open(1920, 1800);
  // ติดป้ายแถวตามรหัส ลำดับแถวขึ้นกับการเรียงของชั้นวาง
  await p.evaluate(() =>
    document.querySelectorAll("[data-jav-batch-wrap] tbody tr").forEach((tr) => {
      const m = tr.querySelector("[data-jav-src]")?.textContent.match(/ABC-?(\d+)/);
      if (m) tr.setAttribute("data-tc", m[1]);
    }),
  );
  const row = (i) => `[data-jav-batch-wrap] tbody tr[data-tc="${100 + i}"]`;
  // แถบกรองข้างหลังหน้าต่าง เรื่องตัวอย่างยังไม่มีข้อมูลสักเรื่อง (584.37 584.41)
  const bar = await p.evaluate(() => ({
    n: document.querySelector("[data-jav-open-batch]")?.textContent.trim(),
    clr: document.querySelector("[data-jav-clear-filter]")?.getAttribute("aria-disabled"),
    clrIcon: !!document.querySelector("[data-jav-clear-filter] svg"),
    picked: document.querySelectorAll("[data-jav-pick][aria-checked=true]").length,
  }));
  check("584.41 ปุ่มดึงนับเรื่องที่ยังไม่มีข้อมูล 8 เรื่อง หน้าต่างเลือกไว้ครบ 8", /\(\d+\)$/.test(bar.n ?? "") && bar.picked === 8, bar);
  check("584.37 ปุ่มล้างตัวกรองมีไอคอน อยู่ตลอด ไม่ได้กรองจางกดไม่ได้", bar.clr === "true" && bar.clrIcon, bar);
  // ปุ่มดึง ไม่ใช้คำว่าติ๊ก ไม่มีแว่นขยาย (584.6)
  const btn = await p.evaluate(() => {
    const x = [...document.querySelectorAll("[role=dialog] .acts button")][0];
    return { t: x.textContent.trim(), search: !!x.querySelector("svg circle") };
  });
  check("584.6 ปุ่มชื่อ ดึงข้อมูลเรื่องที่เลือก ไม่มีไอคอนแว่นขยาย", btn.t === "ดึงข้อมูลเรื่องที่เลือก" && !btn.search, btn);
  const tick = await p.evaluate(() => {
    const d = document.querySelector("[role=dialog]:has([data-jav-batch-wrap])");
    return [d.innerText, ...[...d.querySelectorAll("[title]")].map((e) => e.getAttribute("title"))].filter((s) =>
      s.includes("ติ๊ก"),
    );
  });
  check("584.6 ไม่มีคำว่าติ๊กบนจอและในข้อความตอนชี้", tick.length === 0, tick);
  // คำบอกรุ่นในชื่อสีเขียวหัวเป็ด ต่างจากรหัสตัวหนา (584.3)
  const tag = await p.evaluate((r) => {
    const s = document.querySelector(r + " [data-jav-name-tag]");
    const b = document.querySelector(r + " .jsrc-in b");
    return s ? { t: s.textContent, c: getComputedStyle(s).color, bc: getComputedStyle(b).color } : null;
  }, row(1));
  check(
    "584.3 คำ [Reducing Mosaic] ในชื่อเป็นป้ายสีเขียวหัวเป็ดเข้ม ต่างจากสีรหัส",
    tag?.t === "[Reducing Mosaic]" && tag.c === "rgb(18, 107, 99)" && tag.c !== tag.bc,
    tag,
  );
  // ป้ายรุ่นใต้ช่องรหัส (584.8 584.10)
  const eds = await p.evaluate(
    (r) =>
      [...document.querySelectorAll(r + " [data-jav-edition]")].map((e) => ({
        k: e.dataset.javEdition,
        t: e.textContent,
        c: e.className,
      })),
    row(1),
  );
  check(
    "584.8 ป้าย Reduced Mosaic สีป้ายรุ่น (javpill tag)",
    eds.some((e) => e.k === "reduced-mosaic" && e.t === "Reduced Mosaic" && e.c.includes("tag")),
    eds,
  );
  check(
    "584.10 ป้ายไม่เซ็นเซอร์เป็นภาษาอังกฤษ Uncensored",
    eds.some((e) => e.k === "uncensored" && e.t === "Uncensored"),
    eds,
  );
  // ปกว่างสูง 120 (584.5)
  const empH = await p.evaluate(
    (r) => document.querySelector(r + " [data-jav-cover-empty]")?.getBoundingClientRect().height,
    row(1),
  );
  check("584.5 584.19 584.21 กรอบปกว่างสูง 162 จุด (80 เป็น 120 เป็น 150 แล้ว 162)", Math.round(empH) === 162, empH);
  // ดึงสองเรื่องแรกกับเรื่องสุดท้ายทีละแถว
  for (const i of [1, 2, 8]) {
    await p.click(row(i) + " td:last-child .btn");
  }
  await p.waitForTimeout(1200);
  // การ์ดสามช่องเท่ากัน (584.4)
  const cards = await p.evaluate(
    (r) =>
      [...document.querySelectorAll(r + " [data-jav-card]")].map((c) => ({
        k: c.dataset.javCard,
        w: Math.round(c.getBoundingClientRect().width),
        top: Math.round(c.getBoundingClientRect().top),
        v: c.querySelector(".jinfo-v")?.textContent,
      })),
    row(1),
  );
  const bgs = await p.evaluate(
    (r) => [...document.querySelectorAll(r + " [data-jav-card]")].map((c) => getComputedStyle(c).backgroundColor),
    row(1),
  );
  const tops = await p.evaluate(() =>
    [...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].map((tr) =>
      Math.round(
        tr.querySelector("[data-jav-cover-set]").getBoundingClientRect().top -
          tr.querySelector("td:last-child .btn").getBoundingClientRect().top,
      ),
    ),
  );
  check(
    "584.17 ปุ่มตั้งค่าปกแนวบนเดียวกับปุ่มดึงซ้ำทุกแถว",
    tops.every((d) => Math.abs(d) <= 1),
    tops,
  );
  const lay = await p.evaluate(() => {
    const w = document.querySelector("[data-jav-batch-wrap]");
    const th = [...w.querySelectorAll("thead th")].map((x) => Math.round(x.getBoundingClientRect().width));
    let over = 0;
    const center = [];
    for (const tr of w.querySelectorAll("tbody tr")) {
      const td = tr.querySelector("[data-jav-cover]");
      const r = td.getBoundingClientRect();
      for (const e of td.querySelectorAll("*")) {
        const q = e.getBoundingClientRect();
        if (q.width && q.right > r.right + 0.5) over++;
      }
      const im = td.querySelector(".jcov-empty, .jcov-tall, .jcov-whole").getBoundingClientRect();
      const b = tr.getBoundingClientRect();
      center.push(Math.round(im.top - b.top - (b.bottom - im.bottom)));
    }
    return { th, over, center };
  });
  check(
    "584.20 คอลัมน์ปก 266 คอลัมน์แหล่งข้อมูล 156 รหัส 168 กว้างตามที่ล็อก",
    lay.th[2] === 168 && lay.th[4] === 266 && lay.th[5] === 156,
    lay.th,
  );
  check("584.20 ไม่มีของในช่องปกล้นเข้าคอลัมน์ข้างขวา", lay.over === 0, lay.over);
  check(
    "584.21 ปกอยู่กลางแถวทุกแถว",
    lay.center.every((d) => Math.abs(d) <= 2),
    lay.center,
  );
  const res = await p.evaluate(
    (rs) => rs.map((s) => document.querySelector(s + " [data-jav-res]")?.textContent ?? ""),
    [row(1), row(2), row(3)],
  );
  check(
    "584.27 584.28 ป้ายความละเอียดจริง 1920 × 1080 เป็น FHD 1280 × 720 เป็น HD ไม่รู้ขนาดไม่ขึ้น",
    res.join() === "FHD,HD,",
    res,
  );
  const deb = await p.evaluate(
    (rs) =>
      rs.map((s) => [
        !!document.querySelector(s + " [data-jav-edition=debut]"),
        [...document.querySelectorAll(s + " [data-jav-name-tag]")].map((e) => e.textContent).join("|"),
      ]),
    [row(1), row(3)],
  );
  check(
    "584.24 ป้าย Debut ใต้รหัสและคำ Debut ในชื่อไฮไลต์ Debutante ไม่ขึ้น",
    deb[0][0] && deb[0][1].includes("Debut") && !deb[1][0] && !deb[1][1].includes("Debut"),
    deb,
  );
  const one = await p.evaluate(
    (r) =>
      [...document.querySelectorAll(r + " [data-jav-card]")].map((c) =>
        Math.round(
          c.querySelector(".jinfo-v").getBoundingClientRect().top -
            c.querySelector(".jinfo-k").getBoundingClientRect().bottom,
        ),
      ),
    row(1),
  );
  check("1420 การ์ดสองบรรทัด หัวบน ค่าล่าง ทั้งสามใบ", one.length === 3 && one.every((d) => d >= 0 && d <= 6), one);
  const gapPill = await p.evaluate(() =>
    [...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].map((tr) => {
      const b = tr.querySelector("[data-jav-cover-set]").getBoundingClientRect();
      const s = tr.querySelector(".jcov-side");
      return s && s.childElementCount ? Math.round(s.getBoundingClientRect().top - b.bottom) : 6;
    }),
  );
  check(
    "584.29 ป้ายใต้ปุ่มตั้งค่าปกต่อจากปุ่มทันที ห่างไม่เกิน 8 จุด",
    gapPill.every((g) => g >= 0 && g <= 8),
    gapPill,
  );
  check("584.16 การ์ดสามใบคนละสี", new Set(bgs).size === 3, bgs);
  check(
    "584.13 การ์ดพื้นสีเข้มกว่าพื้นแถว ไม่ใช่ขาวหรือชมพูจางเดิม",
    !bgs.includes("rgb(253, 246, 248)") && !bgs.includes("rgb(255, 255, 255)"),
    bgs,
  );
  check(
    "584.4 การ์ดนักแสดง ค่าย วางขาย สามใบ แถวเดียว กว้างเท่ากัน",
    cards.length === 3 &&
      cards.map((c) => c.k).join() === "actresses,studio,release" &&
      new Set(cards.map((c) => c.w)).size === 1 &&
      new Set(cards.map((c) => c.top)).size === 1,
    cards,
  );
  // นักแสดงว่าง มีปุ่มหาจาก JavLibrary เปิดหน้าต่างเปิดเว็บที่เลือก JavLibrary ไว้ (584.7 584.11)
  const cast = await p.evaluate(
    (r) => ({
      none: document.querySelector(r + " [data-jav-card=actresses] .jinfo-none")?.textContent,
      btn: !!document.querySelector(r + " [data-jav-find-cast]"),
      other: !!document.querySelector('[data-jav-batch-wrap] tbody tr[data-tc="101"] [data-jav-find-cast]'),
    }),
    row(2),
  );
  check(
    "584.7 เรื่องที่ไม่มีนักแสดงขึ้น ยังไม่ได้ชื่อนักแสดง พร้อมปุ่มหาจาก JavLibrary เรื่องที่มีชื่อไม่มีปุ่ม",
    cast.none === "ยังไม่ได้ชื่อนักแสดง" && cast.btn && !cast.other,
    cast,
  );
  // เรื่องที่หาไม่เจอ หน้าต่างเตือนชื่อไฟล์ขึ้นมาเอง ปิดก่อนกดต่อ (BUGS ข้อ 1398)
  const later = p.locator("[data-jav-miss-later]");
  check("1398 ดึงแล้วหาไม่เจอ หน้าต่างเตือนขึ้นเอง", (await later.count()) === 1);
  if (await later.count()) await later.click();
  await p.click(row(2) + " [data-jav-find-cast]");
  await p.waitForSelector("[data-jav-web-open]");
  await p.waitForTimeout(500); // รอแอนิเมชันเปิดหน้าต่างจบ ก่อนวัดตำแหน่ง
  const web = await p.evaluate(() => {
    const d = [...document.querySelectorAll("[role=dialog]")].pop();
    const q = (s) => d.querySelector(s);
    return {
      site: q("button.dd")?.textContent.trim(),
      open: q("[data-jav-web-open]").className,
      openT: q("[data-jav-web-open]").textContent.trim(),
      grab: q("[data-jav-web-grab]").getAttribute("aria-disabled"),
      grabWhy: q("[data-jav-web-grab]").title,
      region: q("[data-jav-region]").getAttribute("aria-disabled"),
      now: [...d.querySelectorAll(".jweb-step")].map((s) => s.hasAttribute("data-now")),
    };
  });
  check(
    "584.11 หน้าต่างเปิดเว็บเลือก JavLibrary ไว้ ปุ่มเปิดเว็บเป็นปุ่มหลักบอกรหัส",
    web.site === "JavLibrary (javlibrary.com)" &&
      web.open.includes("btn-main") &&
      web.openT === "เปิด JavLibrary หน้า ABC-102",
    web,
  );
  check(
    "584.11 ก่อนเปิดเว็บ ปุ่มอ่านทั้งหน้ากับลากกรอบกดไม่ได้และบอกเหตุผล",
    web.grab === "true" && web.region === "true" && web.grabWhy.includes("เปิดหน้าต่างเว็บ"),
    web,
  );
  check("584.11 ไฮไลต์เฉพาะขั้นที่ 2", web.now.join() === "false,true,false", web.now);
  const dd = await p.evaluate(async () => {
    const d = [...document.querySelectorAll("[role=dialog]")].pop();
    const h = () => Math.round(d.getBoundingClientRect().height) + "/" + Math.round(d.getBoundingClientRect().top);
    const a = h();
    d.querySelector("button.dd").click();
    await new Promise((r) => setTimeout(r, 200));
    const b = h();
    const lb = document.querySelector("[role=listbox]");
    const inBody = lb?.parentElement === document.body;
    [...document.querySelectorAll("[role=option]")].find((o) => o.textContent.includes("JavBus")).click();
    await new Promise((r) => setTimeout(r, 200));
    return { a, b, c: h(), inBody };
  });
  check("584.11 ดรอปดาวน์เลือกเว็บลอยบนสุด หน้าต่างไม่ยืดหดตอนกางและเลือก", dd.inBody && dd.a === dd.b && dd.b === dd.c, dd);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  // ดึงไม่สำเร็จสรุปบรรทัดเดียว กางดูทีละเว็บ (584.1)
  const err = await p.evaluate((r) => {
    const e = document.querySelector(r + " [data-jav-err]");
    return e ? { t: e.querySelector(".toolbad")?.textContent, h: Math.round(e.getBoundingClientRect().height) } : null;
  }, row(8));
  check("584.1 ดึงไม่สำเร็จขึ้นบรรทัดเดียว ไม่พบข้อมูล ลองแล้ว 3 เว็บ", err?.t === "ไม่พบข้อมูล ลองแล้ว 3 เว็บ" && err.h <= 40, err);
  await p.click(row(8) + " [data-jav-err-more]");
  const list = await p.evaluate(
    (r) => [...document.querySelectorAll(r + " .jerr-row b")].map((b) => b.textContent),
    row(8),
  );
  const al = await p.evaluate((r) => {
    const b = document.querySelector(r + " [data-jav-err] .toolbad");
    const n = document.querySelector(r + " .jerr-row b");
    return [
      Math.round(b.getBoundingClientRect().left + parseFloat(getComputedStyle(b).paddingLeft)),
      Math.round(n.getBoundingClientRect().left),
    ];
  }, row(8));
  check("584.14 ชื่อเว็บตรงแนวตัวหนังสือในป้าย ไม่พบข้อมูล", Math.abs(al[0] - al[1]) <= 1, al);
  check("584.1 กางเหตุผลแล้วเห็นทีละเว็บครบ 3 เว็บ", list.join() === "r18.dev,JavDB,JavLibrary", list);
  // คลิกขวาช่องรหัส เมนูสามข้อ (584.8)
  const box = await p.locator(row(1) + " [data-jav-code]").boundingBox();
  await p.mouse.click(box.x + 30, box.y + 15, { button: "right" });
  await p.waitForTimeout(200);
  const menu = await p.evaluate(() =>
    [...document.querySelectorAll("[role=menu] [role=menuitem], .ctx [role=menuitem], [data-ctx] [role=menuitem]")].map(
      (x) => x.textContent.trim(),
    ),
  );
  check(
    "584.8 คลิกขวาช่องรหัสขึ้นเมนู คัดลอก วาง แกะใหม่",
    ["คัดลอกรหัส", "วางรหัสจากคลิปบอร์ด", "แกะรหัสจากชื่อไฟล์อีกครั้ง"].every((s) => menu.some((m) => m.includes(s))),
    menu,
  );
  await p.keyboard.press("Escape");
  check("ไม่มีข้อผิดพลาดในหน้า (ชุดข้อ 584)", errs.length === 0, errs);
  await b.close();
}

if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
