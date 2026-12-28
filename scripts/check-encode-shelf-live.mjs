// ชั้นไฟล์ที่แปลงในโปรแกรมจริง แปลง ขึ้นชั้น อ่านโฟลเดอร์ใหม่ เอาลง แล้วคลังต้องเท่าเดิมทุกช่อง (BUGS ข้อ 1105 · แผน encode ชั้น 1.5 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-encode-shelf-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · คลังใหญ่อ่านหลายรอบ ใช้ราวสามนาที
// ไฟล์เทสสองเรื่อง คลังทั่วไปหนึ่ง คลังผู้ใหญ่หนึ่ง (คลิปที่สร้างเอง) · โฟลเดอร์เก็บไฟล์ที่แปลงอยู่ในโฟลเดอร์ของชั้น จะได้รู้ว่าชั้นไม่อ่านโฟลเดอร์นั้น
// คลัง ค่าตั้ง คิว และประวัติของพี่กันจำไว้ก่อนแล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-shelf/live-guard.mjs) · ไม่ส่งไฟล์ไหนลงถังขยะ · ภาพถ่ายเฉพาะการ์ดของไฟล์เทส
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { bytes, dropNote } from "./check-encode-live/guard.mjs";
import { hash, kit, probe } from "./check-encode-live/kit.mjs";
import { fmtSize, savedPercent } from "./check-encode-shelf/expect.mjs";
import { coversIn, guardShelf, putBack, putShelfBack, takeOurs } from "./check-encode-shelf/live-guard.mjs";
import { differ, rescan, settled, snapshot } from "./check-encode-shelf/live-library.mjs";
import { ES } from "./check-encode-shelf/names.mjs";
import { PORT, connect } from "./lib/cdp-client.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

const PRESETS = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8"));
const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.5",
  TEMP = resolve(`test-media/ผลเทส/encode-shelf-live-${process.pid}`),
  OUT = join(TEMP, "หนัง", "ไฟล์ที่แปลง");
/** สองเรื่องของตัวตรวจ ชื่อที่ไม่มีทางซ้ำกับของจริง และไม่เหมือนรหัสที่โปรแกรมเอาไปค้นเว็บ */
const FILMS = [
  {
    adult: false,
    side: "ทั่วไป",
    media: "main",
    preset: "general-h264-very-fast",
    dir: join(TEMP, "หนัง"),
    title: "ไฟล์เทสชั้นแปลง ทั่วไป",
  },
  {
    adult: true,
    side: "ผู้ใหญ่",
    media: "hdr10",
    preset: "general-h265-very-fast",
    dir: join(TEMP, "ผู้ใหญ่"),
    title: "ไฟล์เทสชั้นแปลง อีกคลัง",
  },
].map((f) => ({ ...f, src: join(f.dir, `${f.title}.mkv`) }));

let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};
const none = (name, list) => check(name, !list.length, { จำนวน: list.length, ตัวอย่าง: list.slice(0, 6) });
const start = Date.now(),
  took = () => `${((Date.now() - start) / 1000).toFixed(0)} วินาที`;

for (const { media } of FILMS)
  if (!existsSync(encodeMedia(media))) {
    console.log(`✗ ไม่มีไฟล์เทส ${encodeMedia(media)} · สร้างด้วย node scripts/make-test-media.mjs --only=encode`);
    process.exit(1);
  }
mkdirSync(SHOTS, { recursive: true });

const c = await connect(),
  t = kit(c),
  { invoke } = t;
const { note, shelf, why } = await guardShelf(c.evaluate, TEMP, PORT);
if (!note) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
}

/** ตัวเก็บปกปิดอยู่ตั้งแต่เริ่ม เปิดเฉพาะตอนแปลงกับตอนลบต้นฉบับ ปกของไฟล์เทสเอาออกให้ตอนคืน */
const covers = coversIn(shelf.dir),
  collect = (on) => invoke("venc_covers_full_run", { on });
const ours = (x) => x.path.startsWith(TEMP);
const movieAt = async (path) => (await invoke("get_library")).movies.filter((m) => m.path === path);
const itemOf = async ({ adult, src }) => (await invoke("venc_shelf", { adult })).items.find((x) => x.src === src);
const flat = (s) => s.replace(/[\u200b\u2060]/g, "").replace(/\s+/g, " ");
/** พิมพ์ในช่องค้นที่เห็นอยู่ ทับของเดิม · รายการยาวแล้ววาดเฉพาะแถวใกล้จอ ค้นก่อนการ์ดจึงขึ้นแน่ */
async function search(words) {
  await c.evaluate(`[...document.querySelectorAll(".search input")].find((e) => e.offsetParent)?.select()`);
  await c.evaluate(`[...document.querySelectorAll(".search input")].find((e) => e.offsetParent)?.focus()`);
  await (words ? c.type(words) : c.key("Backspace"));
}

/** ใส่ไฟล์เทสลงชั้น จำคลังตอนมีสองเรื่องนี้แล้ว */
async function addFilms(before) {
  for (const f of FILMS) {
    mkdirSync(f.dir, { recursive: true });
    copyFileSync(encodeMedia(f.media), f.src);
  }
  mkdirSync(OUT, { recursive: true });
  const [normal, adult] = FILMS.map((f) => f.dir);
  await invoke("set_settings", {
    patch: {
      folders: [...shelf.folders, normal],
      adultFolders: [...shelf.adultFolders, adult],
      encode: { dir: OUT, jobs: 2, priority: "normal" },
    },
  });
  await rescan(invoke);
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15000);
  // หน้าจอที่เพิ่งโหลดสั่งอ่านโฟลเดอร์เองอีกรอบ เรื่องที่เพิ่งเจอย้ายจากท้ายรายการเข้าที่ จำคลังก่อนนั้นแล้วลำดับไม่ตรง
  await rescan(invoke);
  const base = await snapshot(invoke);
  none("เพิ่มโฟลเดอร์ทดสอบแล้ว เรื่องของพี่กันเท่าเดิมทุกช่อง", differ(before, base, ours));
  for (const f of FILMS) check(`${f.side} ไฟล์เทสขึ้นชั้น`, (await movieAt(f.src)).length === 1);
  return base;
}

/**
 * แปลงทั้งสองเรื่อง · ส่งเลขเรื่องกับคลังไปด้วยเหมือนส่งจากเมนูคลิกขวาของชั้นวาง
 * เรื่องละชุด เรื่อง HDR ต้องใช้ชุด 10 บิต ใช้ชุด 8 บิตโปรแกรมไม่ยอมเริ่มเพราะสีจะซีด
 */
async function encode(base) {
  const ids = [];
  for (const { src, title, adult, preset } of FILMS) {
    const { spec, name } = PRESETS.find((p) => p.id === preset),
      files = [{ path: src, title, adult, movie: (await movieAt(src))[0].id }];
    ids.push(...(await invoke("venc_queue_add", { files, spec, preset, presetName: name })));
  }
  await t.until(async () => (await t.ours(TEMP)).every((i) => i.source || i.bad), 20000);
  await collect(true);
  await invoke("venc_queue_start", { ids });
  check("แปลงจบทั้งสองเรื่อง", (await t.finish(TEMP)) && (await t.ours(TEMP)).every((i) => i.state === "done"), took());
  // ลบต้นฉบับทันทีหลังแปลงเสร็จเป็นเรื่องปกติ ปกต้องเก็บแล้วโดยไม่รอรอบถัดไปของตัวเก็บ (BUGS ข้อ 1111)
  const kept = () => coversIn(shelf.dir).films.filter((f) => ids.some((id) => f.id === `encode:${id}`) || ours(f));
  check("แปลงเสร็จแล้วเก็บปกเต็มของต้นฉบับทันที", await t.until(() => kept().some((f) => f.covers.length), 15000), kept());
  await collect(false);
  await rescan(invoke);
  none("แปลงเสร็จแล้วอ่านโฟลเดอร์ใหม่ คลังเท่าเดิมทุกช่อง ไฟล์ที่แปลงไม่ขึ้นชั้นเอง", differ(base, await snapshot(invoke)));
}

/** แผงของเรื่องนี้ · อีกคลังที่เปิดก่อนยังอยู่ใต้หน้าที่ซ่อน หาแค่คำว่าแผงแล้วได้แผงของหน้านั้น */
const panel = (item) => `[data-es-detail="${item.id}"]`;

/** การ์ดกับแผงตรงกับไฟล์บนดิสก์ */
async function facts(f) {
  const item = await itemOf(f),
    other = await itemOf({ ...f, adult: !f.adult });
  check(`${f.side} มีรายการในหน้าของคลังตัวเอง ไม่อยู่อีกหน้า`, !!item && !other);
  const real = { before: statSync(f.src).size, after: statSync(item.path).size };
  check(`${f.side} ขนาดก่อนกับหลังตรงกับไฟล์บนดิสก์`, item.srcSize === real.before && item.size === real.after, {
    item,
    real,
  });
  await t.page(f.adult ? "encadult" : "encshelf");
  await search(f.title);
  const card = ES.card(item.id);
  check(`${f.side} การ์ดขึ้นบนจอ`, await t.until(() => t.has(card), 8000));
  const said = flat(await t.text(card)),
    want = [fmtSize(real.before), fmtSize(real.after), `${Math.round(Math.abs(savedPercent(item)))}%`, item.line];
  check(
    `${f.side} ใต้ปกตรงกับไฟล์จริง`,
    want.every((w) => said.includes(w)),
    { ได้: said, ต้องได้: want },
  );
  const drawn = `document.querySelector(${JSON.stringify(`${card} img`)})?.naturalWidth > 20`;
  check(`${f.side} ปกโยงจากต้นฉบับ ภาพขึ้นจริง`, !!item.cover && (await t.until(() => c.evaluate(drawn), 6000)), item.cover);
  await c.shot(`${SHOTS}/จริง-การ์ด-${f.side}.png`, card);

  await c.click(`${card} .cover, ${card} td`);
  check(`${f.side} แผงเปิดและรายละเอียดมา`, await t.until(() => t.has(`${panel(item)}[data-ready]`), 15000));
  const file = probe(item.path),
    codec = { h264: "H.264", hevc: "H.265" }[file.video[0]],
    line = async (field) => flat(await t.text(ES.row(field).replace(ES.detail, panel(item))));
  check(`${f.side} บรรทัดภาพบอกชนิดตรงกับไฟล์ใหม่`, (await line("codec")).includes(codec), await line("codec"));
  const sizes = await line("size");
  check(`${f.side} บรรทัดขนาดตรงกับไฟล์จริงทั้งสองฝั่ง`, sizes.includes(want[0]) && sizes.includes(want[1]), sizes);
  const { ram } = (await t.queue()).items.find((i) => i.job.src === f.src).result,
    ramSaid = flat(await t.text(`${panel(item)} [data-es-out="ram"] dd`));
  check(`${f.side} บอกแรมสูงสุดที่วัดจากงานจริง`, ram > 50e6 && ramSaid === fmtSize(ram), { ram, ramSaid });
  const commands = (await t.queue()).items.find((i) => i.job.src === f.src).result.commands,
    shown = await c.evaluate(
      `document.querySelector(${JSON.stringify(ES.cmd.replace(ES.detail, panel(item)))}).textContent`,
    );
  check(
    `${f.side} คำสั่งในแผงคือคำสั่งที่รันจริง`,
    commands.every((x) => shown.includes(x)),
    shown.slice(0, 300),
  );
  await c.shot(`${SHOTS}/จริง-แผง-${f.side}.png`, panel(item));
  const outcome = `${panel(item)} .es-out`;
  await c.evaluate(`document.querySelector(${JSON.stringify(outcome)}).scrollIntoView({ block: "center" })`);
  await c.shot(`${SHOTS}/จริง-ผลการแปลง-${f.side}.png`, outcome);
  return item;
}

/** ขึ้นชั้น อ่านซ้ำ ให้ดาว เอาลง ขึ้นใหม่ เอาลง */
async function upAndDown(f, base) {
  const item = await facts(f),
    press = `${panel(item)} ${ES.act("shelf")}`,
    onShelf = async (want) => {
      await t.until(async () => (await itemOf(f)).onShelf === want, 8000);
      await settled(invoke);
      return movieAt(item.path);
    };
  await c.click(press);
  const [film, ...more] = await onShelf(true);
  check(`${f.side} กดขึ้นชั้นแล้วคลังมีเรื่องนี้เรื่องเดียว`, !!film && !more.length);
  check(
    `${f.side} ป้ายบนเรื่องบอกรายการ ครั้งที่ และคลังถูก`,
    film?.encode?.id === item.id && film.encode.again === 1 && film.encode.adult === f.adult,
    film?.encode,
  );
  check(`${f.side} ไฟล์อยู่ที่เดิม`, existsSync(item.path) && item.path.startsWith(OUT), item.path);
  none(
    `${f.side} ขึ้นชั้นแล้วเรื่องอื่นเท่าเดิมทุกช่อง`,
    differ(base, await snapshot(invoke), (x) => x.path === item.path),
  );
  await rescan(invoke);
  check(`${f.side} อ่านโฟลเดอร์ใหม่ เรื่องไม่หายไม่ซ้ำ`, (await movieAt(item.path)).length === 1);
  await t.page(f.adult ? "adult" : "shelf");
  await search(f.title);
  const tags = `[...document.querySelectorAll("[data-encode-tag]")].filter((e) => e.offsetParent).length`;
  check(
    `${f.side} ชั้นของคลังต้นทางมีป้าย Encode หนึ่งใบ`,
    await t.until(async () => (await c.evaluate(tags)) === 1, 8000),
    await c.evaluate(tags),
  );
  await search("");

  await invoke("set_rating", { id: film.id, stars: 4 });
  await invoke("venc_shelf_put", { ids: [item.id], on: false });
  check(`${f.side} เอาลงแล้วคลังไม่มีเรื่องนี้`, !(await onShelf(false)).length);
  await invoke("venc_shelf_put", { ids: [item.id], on: true });
  const [again] = await onShelf(true);
  check(`${f.side} ขึ้นใหม่ได้ดาวเดิมคืน`, again?.rating === 4, again?.rating);
  await invoke("set_rating", { id: again.id, stars: 0 });
  await renamed(f, item, again);
  await invoke("venc_shelf_put", { ids: [item.id], on: false });
  await onShelf(false);
  none(`${f.side} เอาลงแล้วคลังเท่าเดิมทุกช่อง`, differ(base, await snapshot(invoke)));
  await rescan(invoke);
  none(`${f.side} อ่านโฟลเดอร์ใหม่อีกรอบยังเท่าเดิม`, differ(base, await snapshot(invoke)));
  return item;
}

/** เปลี่ยนชื่อไฟล์จากในโปรแกรม ทั้งไฟล์ที่แปลงและต้นฉบับ รายการตามไป แล้วเปลี่ยนกลับ */
async function renamed(f, item, onShelf) {
  const stem = (path) =>
      path
        .split("\\")
        .pop()
        .replace(/\.[^.]+$/, ""),
    // คิวเพิ่งอ่านไฟล์ที่เปลี่ยนชื่ออยู่ โปรแกรมบอกให้รอแล้วกดใหม่ ทำตามที่บอก (BUGS ข้อ 1283)
    name = async (id, to, left = 40) => {
      try {
        return (await invoke("rename_movie", { id, stem: to })).path;
      } catch (e) {
        if (!left || !String(e.message ?? e).includes("inuse")) throw e;
        await new Promise((r) => setTimeout(r, 250));
        return name(id, to, left - 1);
      }
    };
  const made = await name(onShelf.id, `${stem(item.path)} ชื่อใหม่`);
  let now = await itemOf(f);
  check(`${f.side} เปลี่ยนชื่อไฟล์ที่แปลงแล้วรายการตามไป`, now?.path === made && now.here, { ได้: now?.path, ต้องได้: made });
  await name(onShelf.id, stem(item.path));
  const [source] = await movieAt(f.src),
    moved = await name(source.id, `${stem(f.src)} ชื่อใหม่`);
  now = (await invoke("venc_shelf", { adult: f.adult })).items.find((x) => x.id === item.id);
  check(`${f.side} เปลี่ยนชื่อต้นฉบับแล้วรายการตามไป`, now?.src === moved && now.srcHere, { ได้: now?.src, ต้องได้: moved });
  await name(source.id, stem(f.src));
  now = await itemOf(f);
  check(`${f.side} เปลี่ยนชื่อกลับแล้วรายการเท่าเดิม`, now?.path === item.path && now.id === item.id, now?.path);
}

/** ลบต้นทางแล้วปกยังอยู่ · ไฟล์ที่ถูกแก้แล้วไม่ยอมทิ้ง · เอารายการออกแล้วไฟล์ยังอยู่ */
async function afterwards(f, item) {
  rmSync(f.src);
  await rescan(invoke);
  const left = await itemOf(f);
  check("ลบต้นทางแล้วรายการยังอยู่ บอกว่าต้นฉบับหาย", left && !left.srcHere && !left.movieHere, left);
  const shows = left?.cover && existsSync(left.cover);
  check("ลบต้นทางแล้วปกยังอยู่", shows, left?.cover);
  appendFileSync(item.path, "x");
  const [refused] = await invoke("venc_shelf_trash", { ids: [item.id] });
  check("ไฟล์ขนาดเปลี่ยนไปแล้ว ไม่ยอมส่งลงถังขยะ และบอกเหตุผล", !!refused?.why && existsSync(item.path), refused);
  await invoke("venc_shelf_forget", { ids: [item.id] });
  check("เอารายการออกแล้วไฟล์ยังอยู่", !(await itemOf(f)) && existsSync(item.path));
}

const before = await (async () => {
  await rescan(invoke);
  return snapshot(invoke);
})();
const original = await hash(encodeMedia("main"));
try {
  const base = await addFilms(before);
  await encode(base);
  const items = [];
  for (const f of FILMS) items.push(await upAndDown(f, base));
  await afterwards(FILMS[0], items[0]);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await takeOurs(c.evaluate, TEMP);
  await putBack(c.evaluate, note);
  await putShelfBack(c.evaluate, shelf, PORT);
  const left = differ(before, await snapshot(invoke));
  none("คืนคลังของพี่กันเท่าเดิมทุกช่อง", left);
  if (left.length) console.log(`   สำเนาคลังก่อนเริ่มอยู่ที่ ${shelf.copy}`);
  const now = bytes(),
    { settings } = await invoke("get_settings");
  none(
    "คืนคิว ประวัติ และชุดของพี่กันครบทุกไบต์",
    Object.keys(now).filter((f) => now[f] !== note.files[f]),
  );
  check(
    "คืนโฟลเดอร์ของชั้นกับค่าตั้ง encode",
    [settings.folders, settings.adultFolders ?? [], settings.encode].every(
      (x, i) => JSON.stringify(x) === JSON.stringify([shelf.folders, shelf.adultFolders, note.settings][i]),
    ),
  );
  check("ปกเต็มที่เก็บไว้เท่าเดิมทั้งรูปและรายการ", JSON.stringify(coversIn(shelf.dir)) === JSON.stringify(covers));
  check("สวิตช์เก็บปกเต็มกลับเป็นเดิม", (await invoke("venc_covers_full")).on === shelf.collecting);
  check("ไฟล์เทสต้นแบบไบต์เท่าเดิม", (await hash(encodeMedia("main"))) === original);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${took()} · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
