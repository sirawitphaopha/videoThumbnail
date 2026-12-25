// หน้า encode ในโปรแกรมจริง แปลงไฟล์จริงแล้วนับเฟรม (BUGS ข้อ 1069 · แผน encode ชั้น 1.2 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-encode-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) ราวหนึ่งนาที
// ใส่ไฟล์เทส 1 นาทีสี่ไฟล์ ดีสอง เสียช่วงสั้นหนึ่ง ขาดครึ่งเรื่องหนึ่ง ได้สามไฟล์ ไฟล์เสียบอกเหตุผลและทิ้งต้นฉบับไม่ได้ · เปลี่ยนหน้าไปมางานไม่หยุด · หยุดกลางทางไม่เหลือไฟล์
// ข้อมูลจริงของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs) · ไม่กดถังขยะ ไม่กดหลับหรือปิดเครื่อง
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, truncateSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { bytes, dropNote, guard, putBack } from "./check-encode-live/guard.mjs";
import { hash, kit, probe, row } from "./check-encode-live/kit.mjs";
import { PORT, connect } from "./lib/cdp-client.mjs";
import { checkRun, describeRun, readFrames } from "./lib/frame-code.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

const PRESETS = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8"));
/** ชุดที่เร็วสุดที่เสียง ซับ บท ปก ไปครบ ไฟล์ละราว 17 วินาที (1.1-ชุดตั้งต้น.md) กับชุดที่ช้าพอให้กดหยุดทัน */
const FAST = "general-h264-very-fast",
  SLOW = "matroska-h265-hq";
const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.2";
const TEMP = resolve(`test-media/ผลเทส/encode-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง");

let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};
const start = Date.now(),
  took = () => `${((Date.now() - start) / 1000).toFixed(0)} วินาที`;

for (const key of ["main", "broken"])
  if (!existsSync(encodeMedia(key))) {
    console.log(`✗ ไม่มีไฟล์เทส ${encodeMedia(key)} · สร้างด้วย node scripts/make-test-media.mjs --only=encode`);
    process.exit(1);
  }

const c = await connect(),
  t = kit(c);
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
}

/** สองไฟล์ดี หนึ่งไฟล์เสียช่วงสั้น หนึ่งไฟล์ขาดครึ่งเรื่อง · ทำพร้อมกันสองเรื่อง */
async function fourFiles() {
  mkdirSync(OUT, { recursive: true });
  const files = ["ดีหนึ่ง.mkv", "เสียช่วงสั้น.mkv", "ขาดครึ่งเรื่อง.mkv", "ดีสอง.mkv"].map((n) => join(TEMP, n));
  files.forEach((f, i) => copyFileSync(encodeMedia(i === 1 ? "broken" : "main"), f));
  truncateSync(files[2], Math.floor(statSync(files[2]).size / 2));
  const before = await Promise.all(files.map(hash));
  await t.invoke("set_settings", { patch: { encode: { dir: OUT, jobs: 2, priority: "normal" } } });
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15000);
  check("เปิดหน้า encode จากเมนู", await t.page("encode"));
  check("แถบบนขึ้นโฟลเดอร์ที่ตั้ง", await t.until(async () => (await t.text("[data-enc-dir]")).includes("ไฟล์ที่แปลง"), 4000));

  await t.bring(files, TEMP);
  check("ลากสี่ไฟล์เข้า ขึ้นสี่แถว", await t.until(async () => (await t.ours(TEMP)).length === 4, 5000));
  check("อ่านข้อมูลไฟล์ครบ", await t.until(async () => (await t.ours(TEMP)).every((i) => i.source || i.bad), 20000));
  check("ลากครั้งเดียวไม่ขึ้นเตือนว่าไม่ได้เพิ่ม", !(await t.has(".toast.warn")), await t.text(".toasts"));
  const ids = (await t.ours(TEMP)).map((i) => i.id);
  await t.only(ids);
  await t.preset(PRESETS, FAST, 4);
  check(
    "เลือกชุดให้ทั้งสี่เรื่อง ค่าถึงคิว",
    await t.until(async () => (await t.ours(TEMP)).every((i) => i.preset === FAST), 4000),
    (await t.ours(TEMP)).map((i) => i.preset),
  );
  await c.click("[data-enc-startsel]");
  check(
    "เริ่มเฉพาะที่เลือก ทำพร้อมกันสองเรื่อง",
    await t.until(async () => (await t.ours(TEMP)).filter((i) => i.state === "work").length === 2, 8000),
  );
  check("แถบความคืบหน้าเดิน", await t.until(async () => Number.parseInt(await t.text("[data-enc-pct]"), 10) > 3, 20000));
  await c.shot(`${SHOTS}/จริง-กำลังทำ.png`);

  const pct = async () =>
      c.evaluate(
        `Math.max(0, ...[...document.querySelectorAll("[data-enc-pct]")].map((e) => parseInt(e.textContent)))`,
      ),
    was = await pct();
  await t.page("shelf");
  await t.until(async () => (await t.ours(TEMP)).some((i) => i.state === "done"), 3000, 300);
  await t.page("settings");
  await t.page("encode");
  const now = await pct();
  check("เปลี่ยนหน้าไปมา งานเดินต่อ", now > was || (await t.ours(TEMP)).some((i) => i.state === "done"), {
    ก่อน: was,
    หลัง: now,
  });

  check("คิวจบเอง", await t.finish(TEMP), took());
  const items = await t.ours(TEMP);
  check(
    "สี่ไฟล์ได้สามไฟล์ ไฟล์เสียไม่หยุดคิว",
    items.map((i) => i.state).join() === "done,done,fail,done",
    items.map((i) => i.state),
  );
  const said = await t.text(`${row(ids[2])} [data-enc-why]`);
  check("ไฟล์ที่ขาดครึ่งเรื่องมีเหตุผลใต้แถวบนจอ", said.length > 10 && said.includes(items[2].problem?.title), said);
  const hurt = row(ids[1]),
    note = await t.text(`${hurt} [data-enc-notes]`);
  check("เสียช่วงสั้น บอกว่าหายกี่เฟรม", /1,440 เฟรม ถอดได้ 1,\d+ เฟรม/.test(note), note);
  check("เสียช่วงสั้น ป้ายไม่บอกว่าเสร็จเฉย ๆ", /จุดเสีย/.test(await t.text(`${hurt} .encpill`)));
  check("เสียช่วงสั้น ไม่มีปุ่มทิ้งต้นฉบับ", !(await t.has(`${hurt} [data-enc-trash]`)));
  const why = await t.invoke("venc_trash_source", { id: ids[1] }).then(
    () => "ยอมส่งลงถังขยะ",
    (e) => String(e?.message ?? e),
  );
  check("เสียช่วงสั้น สั่งตรงก็ไม่ยอมทิ้งต้นฉบับ", why !== "ยอมส่งลงถังขยะ" && existsSync(files[1]), why);
  await c.shot(`${SHOTS}/จริง-เสร็จแล้ว.png`);

  // ไฟล์ที่เสียช่วงสั้น เฟรมไม่ครบอยู่แล้ว ตรวจแค่เสียง ซับ และขนาด
  for (const item of items.filter((i) => i.result)) {
    const { path, size } = item.result;
    if (!item.result.damaged) {
      const frames = checkRun(readFrames(path));
      check(`${item.title} ได้ 1,440 เฟรมเรียงครบ`, frames.ok, describeRun(frames));
    }
    const p = probe(path);
    check(`${item.title} ยาว 60 วินาที`, Math.abs(p.seconds - 60) < 0.1, p.seconds);
    check(
      `${item.title} เสียงสอง ซับสอง บทหก และปกไปครบ`,
      p.audio.length === 2 && p.subs.length === 2 && p.chapters === 6 && p.cover,
      p,
    );
    check(`${item.title} ขนาดที่จดตรงกับไฟล์บนดิสก์`, statSync(path).size === size, [statSync(path).size, size]);
    const { proof } = item.result;
    check(
      `${item.title} ใบตรวจครบทุกแทร็ก ไม่มีของหาย`,
      // ภาพ เสียงสอง ซับสอง บท ฟอนต์ ปก · ชุดนี้ทำ MP4 ซึ่งเก็บฟอนต์ไม่ได้
      proof?.length === 8 && proof.every((r) => r.verdict === (r.item === "fonts" ? "left" : "whole")),
      proof,
    );
    const percent = Math.round((1 - size / item.result.srcSize) * 100),
      shown = await t.text(`${row(item.id)} [data-enc-saved]`);
    check(`${item.title} บนจอบอกว่าเล็กลง ${percent}%`, shown.includes(String(percent)), shown);
  }
  check("โฟลเดอร์ปลายทางมีแค่สามไฟล์ ไม่มีของค้าง", readdirSync(OUT).length === 3, readdirSync(OUT));
  check("ไฟล์ต้นทางไบต์เท่าเดิมทุกไฟล์", (await Promise.all(files.map(hash))).join() === before.join());
  return ids;
}

/** เรื่องที่ยาวกว่าสองนาที ซ้อมก่อนแล้วจึงแปลงจริง ไม่ทิ้งไฟล์ซ้อมไว้ (BUGS ข้อ 1212) */
async function rehearsed() {
  const film = join(TEMP, "สามนาที.mkv"),
    made = spawnSync(
      join("src-tauri", "tools", "ffmpeg.exe"),
      [
        ..."-v error -y -stream_loop 2 -i".split(" "),
        encodeMedia("main"),
        ..."-map 0:v:0 -map 0:a:0 -c copy".split(" "),
        film,
      ],
      { windowsHide: true },
    );
  if (made.status) throw new Error(`สร้างไฟล์สามนาทีไม่ได้ ${made.stderr}`);
  await t.invoke("venc_queue_remove", { ids: (await t.ours(TEMP)).map((i) => i.id) });
  await t.bring([film], TEMP);
  await t.until(async () => (await t.ours(TEMP))[0]?.source, 20000);
  const [{ id }] = await t.ours(TEMP),
    was = readdirSync(OUT).length;
  await t.only([id]);
  await t.preset(PRESETS, FAST, 1);
  await t.until(async () => (await t.ours(TEMP))[0].preset === FAST, 4000);
  await c.click(`${row(id)} [data-enc-one]`);
  const phase = () => t.text(`${row(id)} [data-enc-phase]`);
  check("แถวขึ้นว่ากำลังซ้อม", await t.until(async () => (await phase()).includes("กำลังซ้อม"), 20000, 40), await phase());
  await c.shot(`${SHOTS}/จริง-กำลังซ้อม.png`);
  check("ซ้อมผ่านแล้วแปลงจริงต่อเอง", await t.until(async () => /ภาพ|เข้ารหัส/.test(await phase()), 60000, 40), await phase());
  check("คิวจบเอง", await t.finish(TEMP), took());
  const [item] = await t.ours(TEMP);
  check(
    "เรื่องสามนาทีเสร็จ ได้ทั้งเรื่องไม่ใช่สองวินาที",
    Math.abs((item.result?.duration ?? 0) - 180) < 1,
    item.problem ?? item.result?.duration,
  );
  check("ได้ไฟล์ใหม่ไฟล์เดียว ไม่มีไฟล์ซ้อมค้าง", readdirSync(OUT).length === was + 1, readdirSync(OUT));
}

/** หยุดกลางทาง ไม่เหลือไฟล์ค้าง · คิวลงดิสก์จริง */
async function stopMidway(ids) {
  const was = readdirSync(OUT);
  await t.invoke("venc_queue_remove", { ids: ids.slice(1) });
  await t.until(async () => (await c.evaluate(`document.querySelectorAll("[data-enc-row]").length`)) >= 1, 3000);
  await t.only([ids[0]]);
  await t.preset(PRESETS, SLOW, 1);
  check("แก้ค่าเรื่องที่เสร็จแล้ว กลับไปรอ", await t.until(async () => (await t.ours(TEMP))[0]?.state === "wait", 4000));
  await c.click(`${row(ids[0])} [data-enc-one]`);
  const mid = () => t.until(async () => readdirSync(OUT).length > was.length, 20000, 100);
  check("เริ่มแล้วมีไฟล์กำลังเขียนในโฟลเดอร์ปลายทาง", await mid(), readdirSync(OUT));
  await t.until(async () => Number.parseInt(await t.text("[data-enc-pct]"), 10) >= 1, 20000);
  await c.click(`${row(ids[0])} [data-enc-stopone]`);
  check(
    "กดหยุดแล้วเป็นหยุด ไม่ใช่พัง",
    await t.until(async () => (await t.ours(TEMP))[0]?.state === "stop", 15000),
    (await t.ours(TEMP)).map((i) => i.state),
  );
  check("หยุดแล้วไม่เหลือไฟล์ที่ทำค้าง", await t.until(() => readdirSync(OUT).join() === was.join(), 5000), readdirSync(OUT));
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15000);
  await t.page("encode");
  check("โหลดหน้าจอใหม่ คิวยังอยู่และสภาพเดิม", await t.until(() => t.has(`${row(ids[0])}[data-state="stop"]`), 5000));
  check(
    "คิวจดลงไฟล์จริง",
    Buffer.from(bytes()["encode-queue.json"] ?? "", "base64")
      .toString("utf8")
      .includes(ids[0]),
  );
}

try {
  await stopMidway(await fourFiles());
  await rehearsed();
} catch (e) {
  check("ทำจนจบ", false, e.message);
  await c.shot(`${SHOTS}/จริง-ล้ม.png`).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const now = bytes(),
    differ = Object.keys(now).filter((f) => now[f] !== note.files[f]);
  check("คืนคิว ประวัติ และชุดของพี่กันครบทุกไบต์", !differ.length, differ);
  const theirs = (await t.queue()).items,
    changed = note.theirs.flatMap((was, i) =>
      Object.keys(was)
        .filter((k) => JSON.stringify(was[k]) !== JSON.stringify(theirs[i]?.[k]))
        .map((k) => `${was.title} ${k}`),
    );
  check(
    `เรื่องของพี่กัน ${note.theirs.length} เรื่องในคิวเหมือนเดิมทุกช่อง`,
    theirs.length === note.theirs.length && !changed.length,
    changed.slice(0, 6),
  );
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode เท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(note.settings), settings.encode);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${took()} · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
