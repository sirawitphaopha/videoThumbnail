// ตัวตรวจว่าของทุกอย่างตามหนังเรื่องเดิมไป ในโปรแกรมจริง ข้อแดงของรายงานตรวจรอบ 1 กับรอบ 3 (BUGS ข้อ 1518 1525)
// ห่อเป็น MKV แล้วตั้งชื่อใหม่ · เอาโฟลเดอร์ออกแล้วใส่กลับ · คัดลอกไปที่ใหม่ · ให้ดาวระหว่างคิดค่า hash · คืนปกเดิม · นำเข้า .nfo · เอาป้าย SDH ออก · แปลงเสียงที่เริ่มช้า · วางหนังใหม่ในชื่อของไฟล์เก่าที่ยังอยู่
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-film-moved-real.mjs
// หนังทดสอบทำเองใน test-media/ชั้นเทสของตามไฟล์ เพิ่มเป็นโฟลเดอร์คลังผู้ใหญ่ชั่วคราว จบแล้วคืนค่าตั้งและลบของที่ทำ · ไม่แตะหนังจริง ไม่ออกเน็ต
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const ROOT = resolve("test-media/ชั้นเทสของตามไฟล์"),
  A = join(ROOT, "ก"),
  B = join(ROOT, "ย้ายมา"),
  TOOLS = resolve("src-tauri/tools"),
  CODE = "ZZTS-901",
  SHOTS = process.env.SHOTS ?? join(ROOT, "ภาพ");
const run = (tool, args) =>
  execFileSync(join(TOOLS, `${tool}.exe`), args, { encoding: "utf8", windowsHide: true, maxBuffer: 2 ** 26 });
const ff = (...args) => run("ffmpeg", ["-v", "error", "-y", "-nostdin", ...args]);
rmSync(ROOT, { recursive: true, force: true });
for (const d of [A, SHOTS]) mkdirSync(d, { recursive: true });

const film = join(A, `${CODE}.mp4`),
  big = join(A, "ZZTS-902.mkv"),
  base = join(ROOT, "ต้นแบบ.mkv"),
  late = join(A, "ZZTS-903.mkv"),
  poster = (n) => join(ROOT, `รูป${n}.jpg`);
ff(
  "-f",
  "lavfi",
  "-i",
  "mandelbrot=s=640x360:r=25",
  "-f",
  "lavfi",
  "-i",
  "sine=440",
  "-t",
  "4",
  "-c:v",
  "libx264",
  "-c:a",
  "aac",
  film,
);
ff("-i", film, "-c", "copy", base);
// ไฟล์ใหญ่พอให้คิดค่า hash นานจนกดดาวทัน
ff(
  "-f",
  "lavfi",
  "-i",
  "mandelbrot=s=1920x1080:r=25",
  "-t",
  "12",
  "-c:v",
  "rawvideo",
  "-pix_fmt",
  "yuv420p",
  "-allow_raw_vfw",
  "1",
  big,
);
run("mkvmerge", [
  "-q",
  "-o",
  late,
  "--sync",
  "1:500",
  "--original-flag",
  "1:1",
  "--hearing-impaired-flag",
  "1:1",
  base,
]);
for (const [n, hue] of [
  [1, "red"],
  [2, "blue"],
])
  ff("-f", "lavfi", "-i", `color=${hue}:s=800x1200`, "-frames:v", "1", poster(n));

const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: typeof e === "string" ? e : JSON.stringify(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, note = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` · ${JSON.stringify(note)}`}`);
};
/** ถามทั้งคลังแล้วกรองในหน้าจอก่อนส่งกลับ คลังจริงพันกว่าเรื่องใหญ่เกินสายต่อรับไหว */
const ask = (cmd, pick) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}).then((all) => (${pick})(all))`);
const mine = () => ask("get_library", `(l) => l.movies.filter((m) => m.path.startsWith(${JSON.stringify(ROOT)}))`);
const at = async (path) => (await mine()).find((m) => m.path === path);
const until = async (f, ms = 90000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) {
    const v = await f();
    if (v) return v;
  }
  return null;
};
const scan = async () => {
  await sleep(300);
  await inv("scan_library");
  await sleep(300);
  await until(() => ask("get_library", "(l) => !l.scanning"));
};
const meta = (id) => ask("jav_meta_list", `(l) => l.find((m) => m.movieId === ${JSON.stringify(id)}) ?? null`);
const first = (file, pick) =>
  Math.min(
    ...run("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      pick,
      "-show_entries",
      "packet=pts_time",
      "-of",
      "csv=p=0",
      file,
    ])
      .split(/[\r\n,]+/)
      .filter(Boolean)
      .map(Number),
  );
const choose = async (pic) => {
  const info = await inv("poster_open", { path: pic });
  const geo = { rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#ffffff" };
  const r = await inv("poster_render", { req: { geo, format: "jpg", quality: 90, choose: true } });
  return info.error ?? r.error ?? null;
};
const apply = (path, name) =>
  inv("poster_apply", {
    req: { path, output: "mkv", checkSource: false, checkOutput: true, original: "keep", drop: [], name },
  });
const search = (text) =>
  c.evaluate(
    `(() => { const e = [...document.querySelectorAll('[aria-label="ค้นหาคลังหนังผู้ใหญ่"]')].find((x) => x.offsetParent); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`,
  );
/** จำนวนการ์ดบนชั้นกับค่ายของเรื่องนี้ รอจนการ์ดของเรื่องขึ้น */
const cardOf = (id) =>
  until(
    () =>
      c.evaluate(
        `(() => { const all = [...document.querySelectorAll("[data-shelf] [data-mid]")].filter((x) => x.offsetParent), one = all.find((x) => x.dataset.mid === ${JSON.stringify(id)}); return one ? all.length + " " + one.querySelector(".javmeta-row").innerText : ""; })()`,
      ),
    10000,
  );
/** ของที่ต้องตามเรื่องไปทุกครั้ง */
const kept = (m) => m && [m.rating, m.added, m.likes?.length, m.pairs.length, m.sha256?.length, m.status];

const before = (await inv("get_settings")).settings,
  folders = (list) => inv("set_settings", { patch: { adultFolders: [...(before.adultFolders ?? []), ...list] } });
const counts = async () => [
  await ask("jav_meta_list", "(l) => l.length"),
  await ask("get_library", "(l) => l.movies.length"),
];
const count0 = await counts();
const made = new Set();
try {
  await folders([A]);
  await scan();
  const m0 = await until(() => at(film));
  check("เตรียม คลังเห็นหนังทดสอบ", !!m0);
  await inv("set_rating", { id: m0.id, stars: 4 });
  await inv("set_frame_like", { id: m0.id, n: 10, ms: 400, on: true });
  await inv("dev_set_check", { path: film, status: "ok", sha256: "0".repeat(64), checkAt: 1000 });
  const row = {
    movieId: m0.id,
    code: CODE,
    titleOrig: "ชื่อที่แก้เอง",
    titleEn: "",
    releaseDate: "",
    studio: "ค่ายที่แก้เอง",
    label: "",
    series: "",
    director: "",
    actresses: [],
    tags: ["แท็กเอง"],
    coverUrl: "",
    plot: "",
    runtime: "",
    rating: "",
    source: "manual + FANZA",
    updatedAt: "",
    covers: [],
    asked: [],
  };
  const saved = await inv("jav_meta_save", { meta: row });
  made.add(m0.id);
  check("เตรียม บันทึกข้อมูลที่แก้เอง", saved.titleOrig === "ชื่อที่แก้เอง", saved);
  const start = await at(film);
  // เพิ่มโฟลเดอร์กับข้อมูลผ่านคำสั่งตรง หน้าจอยังไม่รู้ โหลดหน้าใหม่ครั้งเดียวก่อนเริ่ม หลังจากนี้ต้องรู้เองจากเหตุการณ์
  const navReady = "document.querySelectorAll('[data-navbar] button').length > 0";
  await c.evaluate("location.reload()").catch(() => {});
  await sleep(2500);
  await until(() => c.evaluate(navReady).catch(() => false));
  await c.evaluate(
    `[...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่").click()`,
  );

  await until(() => c.evaluate(`!!document.querySelector('[aria-label="ค้นหาคลังหนังผู้ใหญ่"]')?.offsetParent`));
  await search(CODE);
  check("เตรียม ค้นรหัสแล้วเห็นการ์ดของไฟล์เดิมบนชั้น", (await cardOf(m0.id))?.startsWith("1 ค่ายที่แก้เอง"));

  // ข้อ 4 กับ 6 ห่อเป็น MKV แล้วตั้งชื่อใหม่
  const bad = await choose(poster(1));
  const wrapped = join(A, "ชื่อใหม่หลังห่อ.mkv");
  const r1 = await apply(film, "ชื่อใหม่หลังห่อ");
  check("ห่อ MP4 เป็น MKV ชื่อใหม่สำเร็จ", !bad && r1.mode === "wrap" && existsSync(wrapped), bad ?? r1);
  await scan();
  const m1 = await at(wrapped);
  made.add(m1?.id);
  check("ไฟล์ใหม่ได้เลขใหม่ ไม่ขึ้นสองใบ", m1 && m1.id !== m0.id && !(await at(film)));
  check("ดาว วันที่ขึ้นชั้น หัวใจ สถานะตรวจ ตามมาครบ", JSON.stringify(kept(m1)) === JSON.stringify(kept(start)), [
    kept(start),
    kept(m1),
  ]);
  const g1 = m1 && (await meta(m1.id));
  check("ข้อมูลหนังผู้ใหญ่ที่แก้เองตามมา", g1?.titleOrig === "ชื่อที่แก้เอง" && g1.source === "manual + FANZA", g1);
  check("แถวเก่าไม่ค้าง", !(await meta(m0.id)));
  const card = await cardOf(m1?.id);
  check("การ์ดบนชั้นเป็นของไฟล์ใหม่ใบเดียว ขึ้นค่ายที่แก้เอง ไม่ต้องปิดเปิดโปรแกรม", card?.startsWith("1 ค่ายที่แก้เอง"), card);
  if (card) await c.shot(join(SHOTS, "การ์ดหลังห่อ.png"), `[data-mid="${m1.id}"]`, 0);

  // ข้อ 7 เอาโฟลเดอร์ออกแล้วใส่กลับ
  await folders([]);
  await scan();
  check("เอาโฟลเดอร์ออก หนังออกจากชั้น", (await mine()).length === 0);
  await folders([A]);
  await scan();
  const m2 = await until(() => at(wrapped));
  check("ใส่โฟลเดอร์กลับ ทุกอย่างเหมือนเดิม", JSON.stringify(kept(m2)) === JSON.stringify(kept(m1)), [kept(m1), kept(m2)]);
  check("ข้อมูลหนังผู้ใหญ่ยังอยู่", (await meta(m2.id))?.titleOrig === "ชื่อที่แก้เอง");

  // ข้อ 5 คัดลอกทั้งโฟลเดอร์ไปที่ใหม่ แล้วเอาที่เก่าออก
  cpSync(A, B, { recursive: true, preserveTimestamps: true, filter: (f) => !f.endsWith("ไฟล์เดิม") });
  const t = statSync(wrapped).mtime;
  utimesSync(join(B, "ชื่อใหม่หลังห่อ.mkv"), t, t);
  await folders([B]);
  await scan();
  const m3 = await until(() => at(join(B, "ชื่อใหม่หลังห่อ.mkv")));
  made.add(m3?.id);
  check("คัดลอกไปที่ใหม่ เลขไฟล์เปลี่ยน", m3 && m3.id !== m2.id);
  check("ย้ายบ้านแล้วของตามมาครบ", JSON.stringify(kept(m3)) === JSON.stringify(kept(m2)), [kept(m2), kept(m3)]);
  const g3 = m3 && (await meta(m3.id));
  check("ข้อมูลหนังผู้ใหญ่ตามไปที่ใหม่", g3?.titleOrig === "ชื่อที่แก้เอง", g3);

  // ข้อ 2 นำเข้า .nfo เติมเฉพาะช่องที่ว่าง
  const home = m3.path.slice(0, -4);
  writeFileSync(
    `${home}.nfo`,
    `<movie><num>${CODE}</num><originaltitle>ชื่อในไฟล์</originaltitle><studio>ค่ายในไฟล์</studio><plot>เรื่องย่อในไฟล์</plot></movie>`,
  );
  const nfo = await inv("jav_nfo_import_all", { movies: [{ movieId: m3.id, path: m3.path }] });
  const g4 = await meta(m3.id);
  check(
    "นำเข้า .nfo ทั้งชุด เติมเรื่องย่อ ไม่ทับชื่อกับค่ายที่แก้เอง",
    nfo.filled === 1 && g4.plot === "เรื่องย่อในไฟล์" && g4.titleOrig === "ชื่อที่แก้เอง" && g4.studio === "ค่ายที่แก้เอง",
    [nfo, g4],
  );
  const again = await inv("jav_nfo_import_all", { movies: [{ movieId: m3.id, path: m3.path }] });
  check("นำเข้าซ้ำ บอกว่าครบอยู่แล้ว ไม่เขียน", again.same === 1 && again.metas.length === 0, again);

  // ข้อ 8 ให้ดาวระหว่างคิดค่า hash หลังเปลี่ยนปก
  const bigB = join(B, "ZZTS-902.mkv");
  const mb = await at(bigB);
  await inv("dev_set_check", { path: bigB, status: "ok", sha256: "1".repeat(64), checkAt: 1000 });
  await choose(poster(1));
  await c.evaluate(
    `window.__done = null; window.__TAURI_INTERNALS__.invoke("poster_apply", ${JSON.stringify({ req: { path: bigB, output: "mkv", checkSource: false, checkOutput: false, original: "keep", drop: [] } })}).then((r) => (window.__done = r), (e) => (window.__done = { error: JSON.stringify(e) })); true`,
  );
  // ไฟล์บนดิสก์เปลี่ยนแล้ว เหลือแต่คิดค่า hash
  const size0 = mb.size;
  await until(async () => statSync(bigB).size !== size0 || (await c.evaluate("!!window.__done")), 60000);
  const hashing = !(await c.evaluate("!!window.__done"));
  const star = await inv("set_rating", { id: mb.id, stars: 5 });
  const done = await until(() => c.evaluate("window.__done"), 120000);
  const mb2 = await at(bigB);
  check("กดดาวทันระหว่างงานยังไม่จบ", hashing && star.rating === 5, [hashing, star.error]);
  check(
    "เปลี่ยนปกเสร็จแล้วดาวที่เพิ่งกดยังอยู่ ค่า hash เป็นของไฟล์ใหม่",
    done && !done.error && mb2.rating === 5 && mb2.sha256 !== "1".repeat(64),
    [done, mb2.rating, mb2.sha256],
  );

  // ข้อ 1 คืนปกเดิม โปรแกรมต้องรู้ว่ามีงานอยู่ตลอด
  await choose(poster(2));
  const swapped = await apply(bigB);
  const olds = await inv("poster_old_covers", { path: bigB });
  const jobs = await c.evaluate(
    `(async () => { const call = window.__TAURI_INTERNALS__.invoke; let end = null; const seen = []; call("poster_restore_old", ${JSON.stringify({ path: bigB, id: olds[0]?.id ?? "" })}).then((r) => (end = { ok: r }), (e) => (end = { error: String(e) })); while (!end) seen.push(await call("running_jobs")); return { end, max: Math.max(0, ...seen), gaps: seen.filter((n) => n < 1).length, n: seen.length, after: await call("running_jobs") }; })()`,
  );
  check("คืนปกเดิมสำเร็จ", !swapped.error && !!jobs.end.ok, [swapped.error, jobs]);
  check("ระหว่างคืนปก ปิดโปรแกรมแล้วต้องถามก่อน เพราะนับเป็นงานอยู่", jobs.max >= 1 && jobs.gaps <= 1 && jobs.after === 0, jobs);

  // ข้อ 10 กับ 11 แปลงเสียงที่เริ่มช้าครึ่งวินาที และเอาป้ายออก
  const lateB = join(B, "ZZTS-903.mkv");
  const src = await inv("merge_inspect", { path: lateB });
  const tracks = src.tracks.map((x) =>
    x.kind === "audio"
      ? { ...x, hearingImpaired: false, original: false, pair: false, convert: { codec: "flac", p: {} } }
      : x,
  );
  check(
    "เตรียม แทร็กเสียงมีป้ายสองป้ายและเริ่มที่ 0.5 วินาที",
    src.tracks.some((x) => x.hearingImpaired && x.original) && first(lateB, "a:0") > 0.45,
  );
  const mr = await inv("merge_apply", {
    req: {
      movie: lateB,
      tracks,
      covers: { portrait: "keep", land: "keep" },
      output: "mkv",
      original: "keep",
      checkSource: false,
      checkOutput: true,
      fonts: [],
    },
  });
  const gap = first(lateB, "a:0") - first(lateB, "v:0");
  check("รวมแล้วเสียงที่แปลงยังเริ่มช้ากว่าภาพ 0.5 วินาที", !mr.error && mr.verified && Math.abs(gap - 0.5) < 0.045, [
    mr.error,
    gap,
  ]);
  const out = await inv("merge_inspect", { path: lateB });
  check(
    "ป้าย SDH กับภาษาต้นฉบับที่เอาออก ไม่ติดไปในไฟล์ใหม่",
    out.tracks.every((x) => !x.hearingImpaired && !x.original),
    out.tracks,
  );

  // เก็บไฟล์เก่าไว้อีกชื่อ แล้ววางหนังใหม่ในชื่อเดิม ของแต่ละเรื่องต้องอยู่กับไฟล์ของมัน (BUGS ข้อ 1525)
  const place = join(B, "ชื่อใหม่หลังห่อ.mkv"),
    aside = join(B, "เก่าเก็บไว้.mkv");
  const own = await at(place);
  renameSync(place, aside);
  cpSync(base, place);
  await scan();
  const [stay, fresh] = [await until(() => at(aside)), await until(() => at(place))];
  made.add(fresh?.id);
  check("ไฟล์เก่าที่เปลี่ยนชื่อ ดาว หัวใจ วันที่ขึ้นชั้น อยู่กับไฟล์เก่า", JSON.stringify(kept(stay)) === JSON.stringify(kept(own)), [
    kept(own),
    kept(stay),
  ]);
  check("ข้อมูลหนังผู้ใหญ่อยู่กับไฟล์เก่า", (await meta(stay?.id))?.titleOrig === "ชื่อที่แก้เอง", await meta(stay?.id));
  check("หนังใหม่ในชื่อเดิมเริ่มจากว่าง", fresh?.rating === 0 && !fresh.likes?.length && !(await meta(fresh.id)), [
    fresh && kept(fresh),
    await meta(fresh?.id),
  ]);
} catch (e) {
  check("ตัวตรวจทำงานจนจบ", false, String(e?.stack ?? e));
} finally {
  await search("").catch(() => {});
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [] } });
  await scan();
  for (const id of made) if (id) await inv("jav_meta_remove", { movieId: id });
  await inv("dev_forget_parked", { under: ROOT });
  // ปกรุ่นก่อนของหนังทดสอบ เอาออกจากที่เก็บด้วยคำสั่งของโปรแกรมเอง เฉพาะเรื่องที่อยู่ในโฟลเดอร์ทดสอบ
  const olds = (await inv("poster_old_cover_groups")).filter((g) => g.path.startsWith(ROOT));
  if (olds.length) await inv("poster_old_cover_trash", { keys: olds.map((g) => g.key) });
  const now = await counts();
  check("จบแล้วคลังจริงมีหนังและข้อมูลเท่าเดิม", String(now) === String(count0), [count0, now]);
  rmSync(ROOT, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
