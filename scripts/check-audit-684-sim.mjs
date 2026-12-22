// ตัวตรวจบั๊กของรุ่น 0.13.22 ฝั่งหน้าจอ รันในระบบจำลอง ไม่ต้องเปิดโปรแกรม (docs/AUDIT-2026-12-18-ตรวจทาน-DeepSeek-0.13.22.md · BUGS ข้อ 684 685)
// ข้อที่ต้องใช้ mpv กับไฟล์รูปจริงอยู่ check-audit-684-live.mjs
// รันทั้งหมด  node scripts/check-audit-684-sim.mjs
// รันบางข้อ  node scripts/check-audit-684-sim.mjs 2,12   (เลขข้อในรายงาน AUDIT)
// ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
//
//   1  ไม่มีภาพ 18+ ติดตามอยู่ใน git          2  หน้าดูหนังใช้ได้ครบตั้งแต่เริ่มเล่น ไม่ต้องรอตารางเฟรม
//   10 ปกจับคู่ที่เก็บเป็น PNG เปิดครอปยังเป็น PNG   15 หน้าครอปของปกจับคู่มีแถบปรับเอียง
//   16 ตารางเฟรมมาทีหลัง หนังไปตรงเฟรมที่สั่ง       19 รูปเปิดไม่ได้ ใช้ภาพตัวอย่าง หรือขึ้นข้อความแทนค้าง
//   11 ชื่อนักแสดงสะกดต่างกันรวมเป็นคนเดียว     12 ลบบางช่อง ช่องอื่นที่พิมพ์ค้างไว้ต้องอยู่
//   13 กดไม่บันทึก ต้องไม่เขียนและไม่ลบข้อมูล    14 หาชื่อนักแสดงของเรื่องที่ยังไม่มีข้อมูล ต้องได้รหัสเรื่องด้วย
//   17 คำบนปุ่มอ่านหน้าเว็บตรงกับที่ทำจริง       18 ปฏิทินไม่เด้งกลับเดือนเดิม และเลื่อนทีละปีได้
// แบ่งเป็นส่วนในโฟลเดอร์ check-audit-684-sim/ (BUGS ข้อ 936) part-1
import { META, act, adult, b, check, item, open, results, vite } from "./check-audit-684-sim/part-1.mjs";

await item(19, async () => {
  // ชั้นวาง แผงรายละเอียด ครอปใหม่ แล้วครอปละเอียด · รูปต้นฉบับเปิดไม่ได้ทั้งสองกรณี
  const go = async (both) => {
    const p = await open({
      over: {
        poster_open: `const r = await window.__fxOverBase.poster_open(a); return { ...r, path: "/ไม่มีรูปนี้.jpg"${both ? ', preview: "/ไม่มีรูปนี้ด้วย.jpg"' : ""} };`,
        link_open_row: `const r = await window.__fxOverBase.link_state(a); return { ...r, rows: r.rows.map((x, i) => (i ? x : { ...x, id: a.id, tall: r.rows.find((y) => y.tall).tall })) };`,
      },
    });
    for (const k of await p.$$(".book[data-mid]")) {
      if (await p.$("[data-link-recrop]")) break;
      await k.click();
      await p.waitForTimeout(250);
    }
    await p.click("[data-link-recrop]");
    await p.waitForSelector("[data-crop] .cropbox");
    await p.waitForTimeout(500);
    await p.click("[data-crop-detail]");
    await p.waitForTimeout(1500);
    return p;
  };
  const a = await go(false);
  check(
    19,
    "รูปต้นฉบับเปิดไม่ได้ หน้าครอปละเอียดใช้ภาพตัวอย่างแทน",
    await a.evaluate(() => !!document.querySelector("[data-pxc]")),
  );
  await a.close();
  const p = await go(true);
  const t = await p.evaluate(() => ({
    msg: document.querySelector("[data-pxc-failed]")?.textContent ?? "",
    stuck: document.body.innerText.includes("กำลังเปิดรูป…"),
    save: document.querySelector("[data-pxc-save]")?.title,
  }));
  check(
    19,
    "เปิดไม่ได้เลย ขึ้นข้อความบอก ไม่ค้างที่กำลังเปิดรูป",
    t.msg.includes("เปิดรูปนี้ไม่ได้") && !t.stuck && t.save === "เปิดรูปนี้ไม่ได้",
    t,
  );
  return p;
});

/* ---------------------------------------------------------------- ข้อ 16 ตารางเฟรมมาหลังเปิดหนัง */
await item(16, async () => {
  // ภาพเริ่มช้ากว่าเสียง 2 เฟรม ตารางเฟรมมาหลังหนังเปิดแล้ว และอีกกรณีมาระหว่างที่หนังกำลังเปิด
  const table = "const t = await window.__fxOverBase.vid_table(a); return { ...t, base: 83, start: 0 };",
    path = "D:\\หนัง\\ดาวเหนือ (2023).mkv";
  const hold = `await new Promise((r) => { window.__release = r; }); ${table}`;
  const last = (p) =>
    p.evaluate(() => {
      const x = window.__log.filter(([n]) => n === "mpv_watch_open" || n === "mpv_watch_seek").pop();
      return x[1].req?.t0 ?? x[1].t;
    });
  for (const [name, over] of [
    ["ตารางมาทีหลัง", { vid_table: hold }],
    [
      "ตารางมาระหว่างกำลังเปิด",
      {
        vid_table: `await new Promise((r) => setTimeout(r, 500)); ${table}`,
        mpv_watch_open: "await new Promise((r) => setTimeout(r, 1500)); return window.__fxOverBase.mpv_watch_open(a);",
      },
    ],
  ]) {
    const p = await open({ over });
    await p.nav("ดูหนัง");
    await p.evaluate((m) => window.__watchOpen(m, null, 9400, false), path);
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.__release?.());
    await p.waitForTimeout(800);
    const t = await last(p);
    check(16, `${name} หนังปรับไปตรงเฟรมที่สั่ง`, Math.abs(t - 9.483) < 0.002, `ไปที่ ${t} ตรงเฟรมคือ 9.483`);
    await p.close();
  }
  // หนังเล่นไปแล้วก่อนตารางมา ต้องไม่ดึงกลับ
  const p = await open({ over: { vid_table: hold } });
  await p.nav("ดูหนัง");
  await p.evaluate((m) => window.__watchOpen(m, null, 9400, true), path);
  await p.waitForTimeout(2000);
  const n = await p.count("mpv_watch_seek");
  await p.evaluate(() => window.__release());
  await p.waitForTimeout(800);
  check(16, "หนังเล่นไปแล้ว ตารางมาไม่ดึงกลับ", (await p.count("mpv_watch_seek")) === n);
  return p;
});

/* ---------------------------------------------------------------- หน้าต่างแก้ข้อมูล */
const EN = "[data-jav-title-en-input]";
const enVal = (p) =>
  p.evaluate((s) => {
    const e = document.querySelector(s);
    return e ? (e.matches("input,textarea") ? e : e.querySelector("input,textarea")).value : null;
  }, EN);
await item(12, async () => {
  const p = await adult();
  await p.btn("แก้ข้อมูล");
  await p.waitForSelector(EN);
  const box = await p.evaluateHandle((s) => {
    const e = document.querySelector(s);
    return e.matches("input,textarea") ? e : e.querySelector("input,textarea");
  }, EN);
  await box.fill("พิมพ์ค้างไว้");
  await p.click("[data-jav-meta-del]");
  await p.waitForSelector("[data-jav-meta-del-list]");
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-jav-meta-del-list] label")]
      .find((l) => l.textContent.trim() === "แท็ก")
      .querySelector("input")
      .click(),
  );
  await p.waitForTimeout(150);
  await p.click("[data-jav-meta-del-fields]");
  await p.waitForTimeout(800);
  check(12, "แท็กถูกลบจริง (ตัวคุม)", await p.evaluate(() => window.__metas[0].tags.length === 0));
  const v = await enVal(p);
  check(12, "ลบแท็กแล้ว ชื่อเรื่องที่พิมพ์ค้างยังอยู่", v === "พิมพ์ค้างไว้", v ?? "หน้าต่างปิด");
  return p;
});
await item(18, async () => {
  const p = await adult();
  await p.btn("แก้ข้อมูล");
  await p.waitForSelector(EN);
  await p.evaluate(() =>
    [...document.querySelectorAll(".javfld")]
      .find((x) => x.innerText.startsWith("วันวางขาย"))
      .querySelector("input")
      .focus(),
  );
  await p.waitForSelector(".datepick-title");
  const title = () => p.evaluate(() => document.querySelector(".datepick-title")?.textContent ?? "ปิด");
  const t0 = await title();
  await p.click(".datepick-head button >> nth=0");
  await p.waitForTimeout(150);
  const t1 = await title();
  check(18, "กดเดือนก่อนหน้าแล้วเดือนเปลี่ยน (ตัวคุม)", t1 !== t0, `${t0} → ${t1}`);
  await p.click(".datepick-wd >> nth=3");
  await p.waitForTimeout(300);
  const t2 = await title();
  check(18, "กดที่ว่างในปฏิทิน ยังอยู่เดือนที่เลื่อนไป", t2 === t1, `${t1} → ${t2}`);
  check(
    18,
    "เลื่อนทีละปีได้",
    await p.evaluate(() =>
      [...document.querySelectorAll(".datepick button, .datepick select")].some((x) =>
        /ปี/.test((x.getAttribute("aria-label") ?? "") + (x.title ?? "")),
      ),
    ),
  );
  return p;
});

/* ---------------------------------------------------------------- หน้าต่างอ่านจากเว็บ */
const webOver = (web, r18) => ({
  jav_web_open: "return null;",
  jav_web_close: "return null;",
  jav_web_grab: `return ${JSON.stringify(web)};`,
  jav_fetch_one: `return ${JSON.stringify(r18)};`,
});
const grab = async (p) => {
  await p.click("[data-jav-web-open]");
  await p.waitForTimeout(500);
  await p.click("[data-jav-web-grab]");
  await p.waitForSelector("[data-jav-web-prev-row]");
  await p.waitForTimeout(300);
};
await item(11, async () => {
  const cases = [
    ["สลับลำดับ (ตัวคุม)", "Aoshima Nazuki", "Nazuki Aoshima"],
    ["Ohashi กับ Oohashi", "Ohashi Miku", "Miku Oohashi"],
    ["Yua กับ Yuua", "Mikami Yua", "Yuua Mikami"],
    ["Sato กับ Satō", "Sato Shiori", "Satō Shiori"],
  ];
  let p;
  for (const [name, r18, web] of cases) {
    await p?.close();
    p = await adult({
      over: webOver({ ...META, actresses: [act(web)] }, { ...META, actresses: [act(r18)] }),
      metas: [{ ...META, actresses: [] }],
    });
    await p.btn("เปิดเว็บหาข้อมูล");
    await p.waitForSelector("[data-jav-web-open]");
    await grab(p);
    const t = await p.evaluate(
      () => document.querySelector('[data-jav-web-prev-row="actresses"]')?.innerText.replace(/\s+/g, " ") ?? "ไม่มีแถว",
    );
    const one = t.includes(r18) && !t.includes(web);
    check(11, `คนเดียวกันสะกดต่างกัน ได้ชื่อเดียว · ${name}`, one, t.slice(0, 70));
  }
  return p;
});
await item(13, async () => {
  const p = await adult({ over: webOver({ ...META, titleEn: "New Title" }, META) });
  await p.btn("เปิดเว็บหาข้อมูล");
  await p.waitForSelector("[data-jav-web-open]");
  await grab(p);
  const before = (await p.count("jav_meta_save")) + (await p.count("jav_meta_remove"));
  await p.click("[data-jav-web-prev-cancel]");
  await p.waitForTimeout(500);
  const n = (await p.count("jav_meta_save")) + (await p.count("jav_meta_remove")) - before;
  check(13, "กดไม่บันทึก ไม่มีคำสั่งเขียนหรือลบข้อมูล", n === 0, `${n} คำสั่ง`);
  return p;
});
await item(14, async () => {
  // เรื่องยังไม่มีข้อมูลเลย หน้าเว็บให้มาแค่ชื่อนักแสดง ไม่มีรหัส · ข้อมูลที่บันทึกต้องมีรหัสที่แกะจากชื่อไฟล์
  const web = {
    ...META,
    code: "",
    titleOrig: "",
    titleEn: "",
    releaseDate: "",
    studio: "",
    tags: [],
    actresses: [act("Mikami Yua")],
  };
  const p = await adult({ over: webOver(web, web), metas: [] });
  await p.btn("เปิดเว็บหาข้อมูล");
  await p.waitForSelector("[data-jav-web-open]");
  await grab(p);
  await p.click("[data-jav-web-prev-ok]");
  await p.waitForTimeout(700);
  const m = await p.evaluate(() => window.__metas[0] ?? null);
  check(14, "บันทึกชื่อนักแสดงได้ (ตัวคุม)", m?.actresses?.length === 1, m ? m.actresses.map((x) => x.romaji) : "ไม่ได้บันทึก");
  check(14, "เรื่องที่ยังไม่มีข้อมูล บันทึกแล้วมีรหัสเรื่อง", !!m?.code, m?.code || "รหัสว่าง");
  return p;
});
await item(17, async () => {
  const p = await adult({ over: webOver(META, META) });
  await p.btn("เปิดเว็บหาข้อมูล");
  await p.waitForSelector("[data-jav-web-open]");
  await p.click("[data-jav-web-open]");
  await p.waitForTimeout(500);
  const t = await p.evaluate(() => {
    const g = document.querySelector("[data-jav-web-grab]");
    return `${g.title} ${g.closest(".dlg").innerText}`.replace(/\s+/g, " ");
  });
  const bad = t.match(/.{0,18}เฉพาะช่องที่(ยัง)?ว่าง.{0,10}/g) ?? [];
  check(17, "ไม่บอกว่าเติมเฉพาะช่องว่าง เพราะตอนนี้ทับช่องเดิมได้", bad.length === 0, bad);
  return p;
});

/* ---------------------------------------------------------------- ข้อ 27 โปรแกรมเล่นชื่อซ้ำ */
await item(27, async () => {
  const pl = (path) => ({ path, name: "MPC-HC", exists: true, added: false, isDefault: false });
  const p = await open({
    over: {
      list_players: `return { players: ${JSON.stringify([{ ...pl("C:\\A\\wmplayer.exe"), name: "Windows Media Player", isDefault: true }, pl("C:\\A\\mpc-hc64.exe"), pl("C:\\B\\mpc-hc.exe")])}, chosen: null };`,
    },
  });
  await p.click(".book[data-mid] >> nth=0", { button: "right" });
  await p.waitForSelector('[data-ctxmenu] [data-mm="playWith"]');
  await p.hover('[data-mm="playWith"]');
  await p.waitForTimeout(700);
  const rows = await p.evaluate(() =>
    [...document.querySelectorAll('[data-mm^="with:"]')]
      .map((x) => ({ id: x.dataset.mm, t: x.textContent.trim() }))
      .filter((x) => /MPC/.test(x.t)),
  );
  const dup = p.errs.filter((e) => e.includes("same key")).length;
  check(
    27,
    "MPC-HC สองตัว ชื่อในเมนูไม่เหมือนกัน",
    rows.length === 2 && rows[0].t !== rows[1].t,
    rows.map((r) => r.t),
  );
  check(
    27,
    "รหัสในเมนูไม่ซ้ำ ไม่มีคำเตือนรหัสซ้ำ",
    dup === 0 && new Set(rows.map((r) => r.id)).size === rows.length,
    `คำเตือน ${dup}`,
  );
  return p;
});

await b.close();
vite?.kill();
const bad = results.filter((r) => !r.ok);
console.log(
  `\nผ่าน ${results.length - bad.length} ตก ${bad.length}${bad.length ? `  ข้อที่ตก ${[...new Set(bad.map((r) => r.no))].join(" ")}` : ""}`,
);
process.exit(bad.length ? 1 : 0);
