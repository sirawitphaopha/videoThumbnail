// sets-7-8 · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, T, click, clickText, mod, nav, over, pick, text, wait } from "./helpers.mjs";
import { SONG, graphOpen } from "./sets-5-6.mjs";
import { SRC, avDrop } from "./sets-3-4.mjs";

// ชุด 7 ----------------------------------------------------------------
T[103] = async (p, check) => {
  // ความถี่เฉลี่ยแบบซ้อนทุกช่อง เสียงหึ่ง 50 100 150 Hz เฉพาะเส้นที่ 3 (FC) เส้นอื่นเรียบ
  await over(
    p,
    "graph_psd",
    `const r = await window.__fxOverBase.graph_psd(a); const bin = r.rate / r.size;
    r.db = r.db.map((d, k) => d.map((v, i) => { const f = i * bin; const flat = -60 - f / 1000; if (k !== 2 || a.req.series.length < 2) return flat; return [50, 100, 150].some((h) => Math.abs(f - h) < bin * 0.6) ? -20 : flat; }));
    return r;`,
  );
  await graphOpen(p, MOVIE);
  await click(p, "[data-view=psd]");
  await wait(p, 1200);
  await p.evaluate(() =>
    [...document.querySelectorAll(".psdch-seg button")].find((b) => b.innerText.includes("ซ้อน"))?.click(),
  );
  await wait(p, 1500);
  const r = await p.evaluate(() => ({
    mode: document.querySelector(".psdch-seg button.on")?.innerText,
    hum: !!document.querySelector("[data-psdcheck=hum]"),
  }));
  check("103 ซ้อนทุกช่อง เสียงหึ่งเฉพาะช่องกลางยังเจอ ไม่ดูแค่เส้นแรก", r.hum && /ซ้อน/.test(r.mode ?? ""), JSON.stringify(r));
};
T[104] = async (p, check) => {
  await over(p, "graph_cancel", `window.__gcancel = (window.__gcancel ?? 0) + 1; return null;`);
  await over(
    p,
    "graph_overview",
    `await new Promise((ok) => setTimeout(ok, 8000)); return await window.__fxOverBase.graph_overview(a);`,
  );
  await graphOpen(p, MOVIE).catch(() => {});
  // ไฟล์ที่สองส่งผ่าน __cmpPick ไม่เปิดกล่องเลือกไฟล์ (useGraphActions compareOther) · ภาพรวมจำลองให้อ่านนาน 8 วินาที
  await p.evaluate((x) => {
    window.__cmpPick = x;
  }, SONG);
  await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "เทียบ")?.click());
  await p.waitForSelector("[data-cmpstop]", { timeout: 6000 }).catch(() => {});
  const stop = await p.$("[data-cmpstop]");
  if (stop) {
    await stop.click();
    await wait(p, 200);
  }
  const n1 = await p.evaluate(() => window.__gcancel ?? 0);
  if (await p.$("[data-cmpback]")) {
    await click(p, "[data-cmpback]");
    await wait(p, 300);
  }
  const n2 = await p.evaluate(() => window.__gcancel ?? 0);
  const src = ((await SRC("src/pages/graph/cmpBody.tsx")) + (await SRC("src/pages/graph/cmp/cmpHead.tsx"))).replace(
    /\s+/g,
    " ",
  );
  check(
    "104 หน้ารอของการเทียบมีปุ่มหยุด และกดกลับระหว่างอ่านสั่งหยุดอ่าน",
    src.includes("data-cmpstop") &&
      src.includes("if (!ready) void graphApi.cancel(); onBack();") &&
      !!stop &&
      n1 >= 1 &&
      n2 >= 2,
    `ปุ่ม ${!!stop} หยุด ${n1} กลับ ${n2}`,
  );
};
T[111] = async (p, check) => {
  // การทำพื้นใสย้ายไปฝั่ง Rust แล้ว (audio/graphimg/rows.rs) พฤติกรรมจริงตรวจด้วยเทส Rust สองข้อนี้
  const r = await SRC("src-tauri/src/audio/graphimg/tests.rs"),
    d = await SRC("src/pages/graph/saveImg.tsx");
  check(
    "111 กราฟพื้นมืดเก็บพื้นทึบ กราฟพื้นสว่างพื้นใส มีเทส Rust คุม",
    r.includes("fn transparent_keeps_alpha()") &&
      r.includes("fn transparent_matches_old_alpha_formula()") &&
      d.includes("graphApi.saveImage("),
    "",
  );
};
T[117] = async (p, check) => {
  const r = await mod(
    p,
    "/src/pages/graph/TagDialog.tsx",
    `
    const f = (audioOnly) => ({ audioOnly, tags: [{ key: "title", value: "ดาวเหนือ" }], cover: null });
    return { movie: m.tagRows(f(false), null)[0][0], song: m.tagRows(f(true), null)[0][0] };`,
  );
  check(
    "117 ข้อมูลในไฟล์ของหนังขึ้นแถวชื่อเรื่อง เพลงยังเป็นชื่อเพลง",
    r.movie === "ชื่อเรื่อง" && r.song === "ชื่อเพลง",
    JSON.stringify(r),
  );
  const src = await SRC("src/pages/graph/TagDialog.tsx");
  check("117 หัวหน้าต่างของไฟล์หนังเขียนว่าข้อมูลในไฟล์ของ", src.includes(`f && !f.audioOnly ? "ข้อมูลในไฟล์ของ" : "ข้อมูลเพลงของ"`));
};
T[26] = async (p, check) => {
  await nav(p, "บิตเรต");
  await wait(p, 300);
  await pick(p, MOVIE);
  await clickText(p, "เลือกไฟล์จากเครื่อง");
  await p.waitForFunction(() => window.__brDone === true, null, { timeout: 15000 });
  await wait(p, 300);
  const t = await text(p, "[data-brn-ceilsrc]");
  check("26 ป้ายเพดานบอกว่าคิดจากทั้งไฟล์ ไม่บอกว่าเฉลี่ยคูณสองซึ่งไม่ตรงค่าเฉลี่ยในแถวบน", t === "(ทั้งไฟล์ × 2)", t);
  const src = await SRC("src/lib/tips/bitrate.json"); // ข้อความกล่องย้ายไปทะเบียนหมายเหตุแล้ว
  check(
    "26 กล่อง ⓘ เส้นเพดานบอกว่ารวมเสียงและซับทุกแทร็ก และปัดเป็น 1 2 5",
    src.includes("ทั้งไฟล์ × 2") && src.includes("รวมเสียงกับซับทุ"),
  );
};
T[24] = async (p, check) => {
  await over(
    p,
    "convert_probe",
    `window.__pn = (window.__pn ?? 0) + 1; window.__pmax = Math.max(window.__pmax ?? 0, window.__pn); await new Promise((ok) => setTimeout(ok, 120)); window.__pn--; return await window.__fxOverBase.convert_probe(a);`,
  );
  await nav(p, "กราฟเสียง");
  await wait(p, 300);
  await click(p, "[data-gmode=convert]");
  await wait(p, 400);
  const paths = Array.from({ length: 30 }, (_, i) => `D:\\เพลง\\เพลงที่ ${i + 1}.flac`);
  await p.evaluate((ps) => window.__emit("tauri://drag-drop", { paths: ps, position: { x: 900, y: 400 } }), paths);
  await wait(p, 3000);
  const r = await p.evaluate(() => ({
    max: window.__pmax ?? 0,
    rows: document.querySelectorAll("[data-qrow], .qrow, [data-qitem]").length,
  }));
  check("24 ลากเพลง 30 ไฟล์ อ่านข้อมูลไฟล์พร้อมกันไม่เกิน 3 ไฟล์", r.max >= 1 && r.max <= 3, JSON.stringify(r));
  // ชุด 15 · ปกของแถวคิว ส่งข้อมูลปกที่อ่านแล้วกับขนาดรูปเล็ก ฝั่ง Rust ไม่ต้องอ่านไฟล์ซ้ำและไม่ส่งรูปเต็ม (ส่วน Rust ของข้อ 24 กับข้อ 114)
  await over(
    p,
    "convert_probe",
    `const r = await window.__fxOverBase.convert_probe(a); return { ...r, cover: { codec: "mjpeg", width: 1500, height: 1500, stream: 1 } };`,
  );
  await over(
    p,
    "convert_cover",
    `(window.__cov ??= []).push(a); return { url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", bytes: 900000, codec: "mjpeg", width: 1500, height: 1500 };`,
  );
  await p.evaluate(() =>
    window.__emit("tauri://drag-drop", {
      paths: ["D:\\เพลง\\มีปก 1.flac", "D:\\เพลง\\มีปก 2.flac"],
      position: { x: 900, y: 400 },
    }),
  );
  await wait(p, 2500);
  const cov = await p.evaluate(() => window.__cov ?? []);
  check(
    "24 114 แถวคิวขอปกพร้อมข้อมูลปกที่อ่านแล้ว (ไม่อ่านไฟล์ซ้ำ) และขอรูปเล็ก 96 จุด",
    cov.length >= 2 && cov.every((a) => a.known?.stream === 1 && a.thumb === 96),
    JSON.stringify(cov.slice(0, 2)),
  );
};

// ชุด 8 ----------------------------------------------------------------
const HASHES = `return { md5: "a".repeat(32), sha1: null, sha256: "b".repeat(64), crc32: "cccccccc", sha512: null, bytes: 1000, seconds: 2 };`;
const hashStart = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll("[data-hash] button")]
      .find((b) => b.classList.contains("btn-main") && !b.dataset.hashRedo)
      ?.click(),
  );
T[31] = async (p, check) => {
  await over(p, "hash_file", HASHES);
  await nav(p, "MediaInfo");
  await wait(p, 300);
  await avDrop(p, "D:\\ดาวน์โหลด\\หนังที่ยังไม่ขึ้นชั้น.mkv");
  await wait(p, 1200);
  await hashStart(p);
  await wait(p, 600);
  const out = await text(p, "[data-hash]");
  await avDrop(p, MOVIE);
  await wait(p, 1200);
  await hashStart(p);
  await wait(p, 600);
  const inn = await text(p, "[data-hash]");
  check(
    "31 ไฟล์นอกชั้นวางไม่บอกว่าจำค่า SHA-256 ไว้ เรื่องบนชั้นวางยังบอก",
    !!out && out.includes("คำนวณเมื่อ") && !out.includes("ถูกจำไว้") && !!inn && inn.includes("ถูกจำไว้"),
    `${out?.slice(0, 80)} | ${inn?.slice(0, 80)}`,
  );
};
T[32] = async (p, check) => {
  await over(p, "hash_file", HASHES);
  await nav(p, "MediaInfo");
  await wait(p, 300);
  await avDrop(p, MOVIE);
  await wait(p, 1200);
  await p.evaluate(() => window.__applyTone("night"));
  await wait(p, 400);
  const bg = () => p.evaluate(() => getComputedStyle(document.querySelector("[data-hash]")).backgroundColor);
  const b0 = await bg();
  // ให้หน้ามีของเพิ่มลดหลายรอบ ตัวแปลงโทนวาดซ้ำทุกรอบ
  for (let i = 0; i < 3; i++) {
    await p.evaluate(() => {
      const d = document.createElement("div");
      d.style.color = "#123456";
      document.querySelector("#root").append(d);
      setTimeout(() => d.remove(), 50);
    });
    await wait(p, 250);
  }
  const b1 = await bg();
  await p.evaluate(() => window.__applyTone("quartz"));
  await wait(p, 400);
  const b2 = await bg();
  check(
    "32 โทนกลางคืน พื้นการ์ดค่า hash ไม่สลับสีเมื่อหน้าวาดของใหม่ และกลับโทนสว่างแล้วไม่ค้างสีมืด",
    b0 === b1 && b2 === "rgb(255, 255, 255)" && b0 !== b2,
    `${b0} → ${b1} → ${b2}`,
  );
};
T[126] = async (p, check) => {
  const src = await SRC("src/pages/check/ResultDialog.tsx");
  check(
    "126 ปุ่มดูกราฟเสียงช่วงนี้ไม่นับช่วงขาดท้ายที่เขียนว่าภาพเสียงจบ",
    src.includes(`spans.find((sp) => !sp.tail && sp.what.includes("เสียง"))`),
  );
};
T[127] = async (p, check) => {
  await nav(p, "MediaInfo");
  await wait(p, 300);
  await avDrop(p, MOVIE);
  await wait(p, 1200);
  await over(p, "hash_running", `return true;`);
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 300);
  await nav(p, "MediaInfo");
  await wait(p, 600);
  const on = await p.evaluate(() => !!document.querySelector("[data-hash-elsewhere]"));
  check("127 งานค่า hash ที่เริ่มจากหน้าอื่นระหว่างไปเมนูอื่น กลับมาหน้าที่เปิดค้างแล้วการ์ดเหลืองขึ้น", on, on);
};
T[113] = async (p, check) => {
  await nav(p, "ตั้งค่า");
  await p.waitForSelector("[data-setnav=graph]");
  await click(p, "[data-setnav=graph]");
  await wait(p, 300);
  await clickText(p, "TIFF");
  await wait(p, 200);
  await clickText(p, "16 bit");
  await wait(p, 200);
  await clickText(p, "7680");
  await wait(p, 300);
  const t = await p.evaluate(() => document.querySelector("[data-img-bits-note]")?.innerText ?? null);
  if (process.env.SHOTS) {
    await p.evaluate(() => document.querySelector("[data-img-row=bits]")?.scrollIntoView({ block: "center" }));
    await wait(p, 200);
    await p.screenshot({ path: `${process.env.SHOTS}/ข้อ-113-เตือน.png` });
  }
  await clickText(p, "1920");
  await wait(p, 300);
  const t2 = await p.evaluate(() => document.querySelector("[data-img-bits-note]")?.innerText ?? null);
  await clickText(p, "8 bit");
  await clickText(p, "PNG");
  await clickText(p, "ตามจอ");
  // BUGS ข้อ 174.12 บันทึก PNG กับ TIFF ทีละแถวแล้ว 16 bit กว้าง 8,192 จุดแรมเพิ่มราว 20 MB คำเตือนแรมเอาออก ทุกขนาดขึ้นคำอธิบายปกติ
  check(
    "113 กับ 174.12 TIFF 16 bit กว้าง 7680 ไม่เตือนแรมแล้ว ขึ้นคำอธิบายความลึกสีเหมือนกว้าง 1920",
    !!t && !/แรม/.test(t) && t === t2,
    `${t} | ${t2}`,
  );
};
T[139] = async (p, check) => {
  await p.evaluate(() => [...document.querySelectorAll(".book")][0]?.click());
  await wait(p, 300);
  await p.evaluate(() =>
    [...document.querySelectorAll("button")]
      .find((b) => !b.closest("[data-navbar]") && b.innerText.trim() === "MediaInfo")
      ?.click(),
  );
  await wait(p, 600);
  const info = await p.evaluate(() => !!document.querySelector("[data-hash]"));
  await nav(p, "MediaInfo");
  await wait(p, 300);
  await click(p, "[data-mi-shelf]");
  await wait(p, 600);
  const r = await p.evaluate(() => ({
    shelf: document.querySelectorAll(".book").length,
    info: !!document.querySelector("[data-hash]"),
  }));
  check(
    "139 ปุ่มเลือกจากชั้นวางในหน้า MediaInfo พาไปชั้นวาง ไม่ไปหน้าข้อมูลไฟล์ของเรื่องเก่า",
    info && r.shelf > 0 && !r.info,
    JSON.stringify({ info, ...r }),
  );
};

export { HASHES, hashStart };
