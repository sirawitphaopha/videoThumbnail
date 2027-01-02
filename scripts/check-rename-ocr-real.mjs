// เปลี่ยนชื่อ .nfo ฉาก คู่ปก ซับ PGS ที่เปิดทีละส่วน และหยุดย่อฐาน OCR ในโปรแกรมจริง (BUGS ข้อ 1533 · รายงานตรวจรอบ 1 ข้อ 91 113 รอบ 2 ข้อ 44 60 รอบ 3 ข้อ 82)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-rename-ocr-real.mjs [โฟลเดอร์เก็บภาพ]
// ไฟล์ทดสอบทำเองในโฟลเดอร์ชั่วคราว เพิ่มโฟลเดอร์นั้นเข้าคลังชั่วคราว จบแล้วคืนค่าตั้ง ย้อนชื่อ ลบของทดสอบ และเช็กว่าคลังจริงเท่าเดิม ไม่ออกเน็ต
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสชื่อกับ OCR",
  BASE = "ตรวจหยุดย่อฐาน",
  shots = process.argv[2];
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const at = (name) => join(DIR, name);
const ff = (line, out) =>
  execFileSync("src-tauri/tools/ffmpeg.exe", ["-v", "error", "-y", "-nostdin", ...line.split(" "), out], {
    windowsHide: true,
  });
const film = at("zzts-941.mkv"),
  upper = at("ZZTS-941.mkv"),
  nfo = at("ZZTS-941.nfo");
ff("-f lavfi -i mandelbrot=s=640x360:r=24 -t 5 -c:v libx264 -preset ultrafast", film);
ff("-f lavfi -i mandelbrot=s=600x900:r=1 -frames:v 1", at("ปก.jpg"));
const mine = "<movie><title>เขียนเอง</title><lockdata>true</lockdata></movie>";

// ซับ PGS ภาพ 40 × 20 ซ้ายขาวทึบ ขวาโปร่งครึ่งหนึ่ง · แผ่นแรกเปิดให้เห็นแค่ครึ่งซ้าย แผ่นที่สองเห็นทั้งภาพ
const be = (...n) => n.flatMap((x) => [x >> 8, x & 255]);
const seg = (sec, kind, body) => {
  const time = sec * 90000;
  return [0x50, 0x47, ...be(time >>> 16, time & 0xffff), 0, 0, 0, 0, kind, ...be(body.length), ...body];
};
const page = (n, crop) => [
  ...be(1920, 1080),
  0x10,
  0,
  n,
  0x80,
  0,
  0,
  1,
  0,
  0,
  0,
  crop ? 0x80 : 0,
  ...be(100, 200, ...(crop ?? [])),
];
const line = [...Array(20).fill(1), ...Array(20).fill(2), 0, 0];
const dots = Array.from({ length: 20 }, () => line).flat();
const picture = [0, 0, 0, 0xc0, 0, ...be(dots.length + 4, 40, 20), ...dots];
const show = (sec, n, crop) => [
  ...seg(sec, 0x16, page(n, crop)),
  ...seg(sec, 0x14, [0, 0, 1, 235, 128, 128, 255, 2, 235, 128, 128, 128]),
  ...seg(sec, 0x15, picture),
  ...seg(sec, 0x80, []),
];
const clear = (sec, n) => [...seg(sec, 0x16, [...be(1920, 1080), 0x10, 0, n, 0, 0, 0, 0]), ...seg(sec, 0x80, [])];
writeFileSync(
  at("เปิดทีละส่วน.sup"),
  Buffer.from([...show(1, 1, [0, 0, 20, 20]), ...clear(2, 2), ...show(3, 3, null), ...clear(4, 4)]),
);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).catch((e) => ({ error: typeof e === "string" ? e : JSON.stringify(e) }))`,
  );
const pick = (cmd, f) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}).then((all) => (${f})(all))`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)?.slice(0, 600)}`}`);
};
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await f().catch(() => null);
    if (got) return got;
  }
  return null;
};
const scan = async () => {
  await inv("scan_library");
  await sleep(400);
  await until(() => pick("get_library", "(l) => !l.scanning"), 120000);
};
const count = () => pick("get_library", "(l) => l.movies.length");
const counted = () => pick("jav_meta_list", "(l) => l.length");
const movie = () =>
  pick("get_library", `(l) => l.movies.find((m) => m.path.toLowerCase() === ${JSON.stringify(film.toLowerCase())})`);
const linkReply = (js) => q(`const job = await import("/src/lib/linkJob.ts"); ${js}`);

const before = (await inv("get_settings")).settings,
  real = [await count(), await counted()],
  batches = (await inv("jav_rename_history")).map((b) => b.id);
let scene = null,
  meta = null,
  cfg = null;
try {
  await inv("set_settings", { patch: { adultFolders: [...(before.adultFolders ?? []), DIR] } });
  await scan();
  const found = await until(movie, 60000);
  check("เตรียม คลังเห็นหนังทดสอบ", !!found);

  // ประวัติเก็บได้ 30 ชุด เต็มแล้วชุดเก่าสุดของคนใช้จะหลุด จึงไม่เพิ่ม
  if (batches.length < 30) {
    const named = await inv("jav_rename_apply", { items: [{ moviePath: film, newStem: "ZZTS-941" }] });
    const names = readdirSync(DIR).filter((n) => /\.mkv$/i.test(n));
    check("เปลี่ยนแค่ตัวพิมพ์เล็กเป็นใหญ่ได้", named.done === 1 && names.join() === "ZZTS-941.mkv", [named, names]);
  } else {
    console.log("ข้าม เปลี่ยนชื่อ เพราะประวัติเปลี่ยนชื่อเต็ม 30 ชุด");
    renameSync(film, upper);
  }

  meta = found.id;
  await inv("jav_meta_save", { meta: { movieId: meta, code: "ZZTS-941", titleOrig: "ชื่อจากโปรแกรม" } });
  writeFileSync(nfo, mine);
  const out = await inv("jav_nfo_export", { movieId: meta, moviePath: upper });
  const copies = readdirSync(DIR).filter((n) => n.includes(".nfo") && n.endsWith(".bak"));
  check(
    "ส่งออกทับ .nfo ที่เขียนเอง มีสำเนาของเดิมครบ",
    copies.some((n) => readFileSync(at(n), "utf8") === mine),
    [out, copies],
  );
  await inv("jav_nfo_export", { movieId: meta, moviePath: upper });
  const again = readdirSync(DIR).filter((n) => n.includes(".nfo") && n.endsWith(".bak"));
  check("ส่งออกซ้ำโดยไม่มีใครแก้ ไม่เพิ่มสำเนา", again.length === copies.length, again);
  writeFileSync(nfo, `${mine} `);
  await inv("jav_nfo_export", { movieId: meta, moviePath: upper });
  const both = readdirSync(DIR)
    .filter((n) => n.includes(".nfo") && n.endsWith(".bak"))
    .map((n) => readFileSync(at(n), "utf8"));
  check("แก้ .nfo เองอีกรอบ สำเนารอบแรกยังอยู่", both.includes(mine) && both.includes(`${mine} `), both);

  scene = (await inv("scene_add", { path: upper, movie: meta, from: 1, to: 2, frames: [24, 47] })).id;
  const geo = { rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#ffffff" };
  await inv("poster_open", { path: at("ปก.jpg") });
  await inv("poster_render", { req: { geo, format: "jpg", quality: 90, choose: true } });
  const was = statSync(upper).size;
  // เพิ่มฉากแล้วโปรแกรมเปิดหนังทำภาพตัวอย่างอยู่ครู่หนึ่ง ระหว่างนั้นใส่ปกไม่ได้
  let covered;
  await until(async () => {
    covered = await inv("poster_apply", {
      req: { path: upper, output: "mkv", checkSource: false, checkOutput: true, original: "keep", drop: [] },
    });
    return !String(covered.error).includes("inuse");
  }, 20000);
  await inv("poster_clear", { target: null });
  const now = statSync(upper).size;
  const page1 = await inv("scene_list", { movie: meta, path: upper });
  const kept = page1.items?.find((s) => s.id === scene);
  check("ใส่ปกแล้วไฟล์โตขึ้น ฉากจำขนาดใหม่", now > was && kept?.file?.size === now, [was, now, kept, covered]);

  const subs = await inv("sub_images", { path: at("เปิดทีละส่วน.sup"), ff: 0, page: 0, per: 10 });
  // ภาพที่โปรแกรมส่งมาเผื่อขอบข้างละ 4 จุด
  const wide = (subs.items ?? []).map((i) => (i.img ?? i).w);
  check("ซับที่เปิดทีละส่วน ภาพแรกเห็นแค่ครึ่ง ภาพที่สองเห็นเต็ม", wide.join() === "28,48", subs.error ?? wide);

  await inv("ocr_db_delete", { kind: "nocr", name: BASE });
  const req = { kind: "nocr", name: BASE, base: "", overwrite: true, fonts: ["Arial"], sizes: [40] };
  const look = { bold: false, italic: false, lines: 50, chars: "abcdef", merged: "" };
  const taught = await inv("ocr_train", { req: { ...req, ...look } });
  check("ฝึกฐานทดสอบ ไม่มีฟอนต์ที่ล้ม", taught.total > 0 && taught.failed?.length === 0, taught);
  const held = JSON.stringify(await inv("ocr_db_chars", { kind: "nocr", name: BASE }));
  const going = inv("ocr_db_optimize", { name: BASE, maxWrong: 0 });
  await sleep(1500);
  const t0 = Date.now();
  await inv("ocr_train_cancel");
  const stopped = await going;
  const took = Date.now() - t0;
  check("กดหยุดตอนกำลังเตรียมย่อฐาน หยุดในไม่กี่วินาที", /หยุดย่อฐานแล้ว/.test(stopped.error ?? "") && took < 8000, [stopped, took]);
  check("หยุดแล้วฐานไม่เปลี่ยน", JSON.stringify(await inv("ocr_db_chars", { kind: "nocr", name: BASE })) === held);

  // หน้าต่างฐานตัวอักษร กดย่อฐานแล้วกดหยุดแบบที่คนใช้กด
  const see = (js, ms) => until(() => q(js), ms);
  await c.click('button.nav[aria-label="ซับไตเติล"]');
  await c.ready("__subClear");
  await q("window.__subClear(); return 1;");
  await sleep(400);
  await q(`window.__subOpen(${JSON.stringify(at("เปิดทีละส่วน.sup"))}); return 1;`);
  await see("return !!document.querySelector('[data-ocr-open], [data-ocr-other-open]');");
  for (const way of ["[data-ocr-open]", "[data-ocr-other-open]"])
    if (await q(`return !!document.querySelector('${way}');`)) await c.click(way);
  await see("return window.__ocrJob?.get().rows.length === 2;");
  cfg = await q("return window.__ocrJob.get().cfg;");
  await q(`window.__ocrJob.setCfg({ engine: "nocr", nocrDb: ${JSON.stringify(BASE)} }); return 1;`);
  await sleep(300);
  await c.click("[data-ocr-db-open]");
  await see("return document.querySelectorAll('[data-ocr-db-dlg] [data-db-var]').length > 0;");
  await c.click("[data-db=optimize]");
  await see("return !!document.querySelector('[data-db-opt-ok]');");
  await c.click("[data-db-opt-ok]");
  const button = await see("return document.querySelector('[data-db=optimize-stop]')?.innerText;", 5000);
  await sleep(1000);
  if (shots) await c.shot(join(shots, "ย่อฐาน-ปุ่มหยุด.png"), "[data-ocr-db-dlg]", 12);
  await c.click("[data-db=optimize-stop]");
  const said = await see(
    "return document.querySelector('[data-db-msg]')?.innerText.match(/หยุดย่อฐานแล้ว/)?.[0] ?? (document.querySelector('[data-db-err]') ? 'กล่องแดง' : null);",
  );
  check("หน้าต่างฐานมีปุ่มหยุดย่อฐาน กดแล้วหยุดและบอกผล", button === "หยุดย่อฐาน" && said === "หยุดย่อฐานแล้ว", [button, said]);
  check("หยุดแล้วปุ่มหยุดหายไป", await q("return !document.querySelector('[data-db=optimize-stop]');"));
  if (shots) await c.shot(join(shots, "ย่อฐาน-หยุดแล้ว.png"), "[data-ocr-db-dlg]", 12);
  await c.key("Escape");

  await c.click('button.nav[aria-label="จับคู่ปก"]');
  const old = await linkReply("return job.getLinkJob().view;");
  await linkReply(
    'job.setLinkJob({ view: "start", reply: { ...job.getLinkJob().reply, warning: "อ่านคู่ที่ทำไว้ไม่ได้ เก็บไฟล์เดิมไว้แล้ว เริ่มใหม่" } }); return 1;',
  );
  const told = await until(() => q("return document.querySelector('[data-link-warning]')?.innerText;"), 8000);
  check("อ่านคู่ปกที่ค้างไว้ไม่ได้ หน้าจับคู่บอก", told?.includes("เก็บไฟล์เดิมไว้แล้ว"), told);
  if (shots) await c.shot(join(shots, "จับคู่ปก-อ่านคู่เดิมไม่ได้.png"), "[data-link-warning]", 20);
  await linkReply(
    `job.setLinkJob({ view: ${JSON.stringify(old)}, reply: await window.__TAURI_INTERNALS__.invoke("link_state") }); return 1;`,
  );
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  await c.key("Escape");
  if (cfg)
    await q(
      `window.__ocrJob.setCfg(${JSON.stringify({ engine: cfg.engine, nocrDb: cfg.nocrDb })}); window.__subClear?.(); return 1;`,
    );
  await inv("ocr_db_delete", { kind: "nocr", name: BASE });
  if (scene) await inv("scene_remove", { ids: [scene] });
  for (const b of await inv("jav_rename_history"))
    if (!batches.includes(b.id)) await inv("jav_rename_undo", { id: b.id });
  if (meta) await inv("jav_meta_remove", { movieId: meta });
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [] } });
  await scan();
  await inv("dev_forget_parked", { under: DIR });
  const left = (await inv("jav_rename_history")).map((b) => b.id);
  check("จบแล้วประวัติเปลี่ยนชื่อเท่าเดิม", left.join() === batches.join(), [batches, left]);
  const after = [await count(), await counted()];
  check("จบแล้วคลังจริงเท่าเดิม", after.join() === real.join(), [real, after]);
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
