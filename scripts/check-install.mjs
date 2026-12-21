// เทสขั้น 8 ตัวติดตั้ง (แผนขั้น 8) · ลงแล้วเปิดได้ เครื่องมือครบ · ถอนการติดตั้งได้ ไม่ลบไฟล์หนัง
// ไม่มีหน้าต่างเด้งขึ้นจอ (พี่กันลงเวร คนอื่นใช้คอม) · ติดตั้งแบบเงียบ /S ลงโฟลเดอร์ทดสอบบนไดรฟ์ D · เปิดตัวที่ติดตั้งแบบอยู่หลังสุด (MOVIE_SHELF_BACKGROUND)
// ถอนการติดตั้งแบบเงียบตอนจบ ไม่ทิ้งโปรแกรมค้างในเครื่อง
// 🔴 เครื่องที่ติดตั้งตัวจริงไว้แล้ว (เครื่องพี่กัน) ห้ามแตะของพี่กัน (BUGS ข้อ 2 · 10 พ.ย. 2569 พี่กันทัก "เธอมาปิดโปรแกรมเราทำไมม")
//   ปิดเฉพาะโปรแกรมที่รันจากโฟลเดอร์ทดสอบ ตัวที่พี่กันเปิดใช้อยู่และโหมดพัฒนาไม่โดน
//   ตัวติดตั้งตัวทดสอบเขียนทับทางลัด รายการในหน้าถอนโปรแกรม และค่าที่จำโฟลเดอร์ที่ลง (ชื่อเดียวกับของพี่กัน)
//   ตัวถอนตอนจบลบทิ้งทั้งหมด · สำรองไว้ก่อนติดตั้ง แล้วคืนให้เหมือนเดิมหลังถอน
// ใช้: node scripts/check-install.mjs  (หลัง npm run tauri build)
// แบ่งเป็นส่วนในโฟลเดอร์ check-install/ (BUGS ข้อ 936) part-1
import {
  BAK,
  DEST,
  MOVIES,
  OLD_DATA,
  OUT,
  TAKC_SHA,
  TAK_DIR,
  TMP,
  c,
  check,
  confBak,
  env,
  exe,
  existsSync,
  fileSha,
  join,
  lnkBak,
  movieSha,
  readdirSync,
  regBak,
  resolve,
  restore,
  results,
  rmSync,
  sha0,
  sleep,
  spawnSync,
  statfsSync,
  testProcs,
  uninst,
  writeFileSync,
} from "./check-install/part-1.mjs";

if (c) {
  const q = (js) => c.evaluate(`(() => { ${js} })()`);
  const inv = (cmd, args = {}) =>
    c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
  const waitFor = async (js, ms = 30000) => {
    for (let t = 0; t < ms; t += 200) {
      try {
        if (await q(js)) return true;
      } catch {
        /* หน้ายังโหลด */
      }
      await sleep(200);
    }
    return false;
  };
  await waitFor("return !!window.__TAURI_INTERNALS__", 30000);
  const origin = await q("return location.origin");
  check("หน้าจอโหลดจากในตัวโปรแกรม ไม่ใช่เซิร์ฟเวอร์ทดสอบ", origin === "http://tauri.localhost", origin);
  const tools = await inv("check_tools");
  check(
    "ตัวที่ติดตั้งเรียกเครื่องมือทั้ง 6 ตัวได้ พร้อมเลขรุ่น",
    tools.length === 6 && tools.every((t) => t.ok),
    tools.map((t) => `${t.name} ${t.ok ? "พร้อม" : "ไม่พร้อม"}`).join(" · "),
  );
  // ตัวแปลงเสียง (แผนเสียงและซับ ขั้น 9) · ตัวที่แนบมาเรียกได้ทุกตัว Monkey's Audio ถามรุ่นจาก DLL ได้ · คำสั่งหน้าแปลงเสียงมีในตัวจริง
  const encs = await inv("encoders_status");
  const encOk = ["flac", "opusenc", "lame", "wavpack", "MACDll64", "Takc", "refalac64", "ffmpeg"].every(
    (n) => encs.find((e) => e.name === n)?.ok,
  );
  const ver = (n) => encs.find((e) => e.name === n)?.version;
  const takcSha = existsSync(join(TAK_DIR, "Takc.exe")) ? fileSha(join(TAK_DIR, "Takc.exe")) : "ไม่มีไฟล์";
  check(
    "ตัวที่ติดตั้งเรียกตัวแปลงเสียงที่แนบมาได้ครบ flac opusenc lame wavpack Monkey's Audio 13.72 TAK 2.3.3 ffmpeg พร้อมเลขรุ่น · Takc.exe แตกจาก zip ที่แนบมาใหม่ hash ตรง พร้อมสัญญาอนุญาต",
    encOk &&
      ver("MACDll64") === "13.72" &&
      ver("Takc") === "2.3.3" &&
      encs.find((e) => e.name === "Takc")?.source === "bundled" &&
      takcSha === TAKC_SHA &&
      existsSync(join(TAK_DIR, "Readme.html")),
    `${encs.map((e) => `${e.name} ${e.ok ? e.version : "ไม่มี"}`).join(" · ")} · Takc.exe ${takcSha.slice(0, 16)}`,
  );
  const probe = await inv("convert_probe", {
    path: resolve("test-media", "สร้าง", "เสียงซับ", "เพลงทดสอบ 96k.flac"),
  }).then(
    (f) => `${f.codec} ${f.tags.length} ช่อง ปก ${!!f.cover}`,
    (e) => "ผิด " + String(e),
  );
  check("ตัวที่ติดตั้งอ่านไฟล์เสียงเข้าคิวแปลงได้ (ข้อมูลเพลงกับปก)", probe.startsWith("flac 5 ช่อง ปก true"), probe);
  const fakeFree = await inv("dev_fake_free", { bytes: 0 }).then(
    () => "เรียกได้",
    (e) => String(e),
  );
  check("คำสั่งหลอกที่ว่างสำหรับเทส (dev_fake_free) ไม่มีในตัวติดตั้งจริง", !fakeFree.includes("เรียกได้"), fakeFree.slice(0, 80));
  const devCmd = await inv("dev_set_check", { path: "x", status: "ok" }).then(
    () => "เรียกได้",
    (e) => String(e),
  );
  check(
    "คำสั่งสำหรับเทส (dev_set_check graph_dev_forget) ไม่มีในตัวติดตั้งจริง",
    !devCmd.includes("เรียกได้"),
    devCmd.slice(0, 80),
  );
  await inv("set_settings", {
    patch: { folders: [MOVIES], viewMode: "grid", coverSize: "m", coverOrient: "tall", rescanOnStart: true },
  });
  await c.evaluate("location.hash = ''; location.reload()");
  await sleep(2500);
  const shelfOk = await waitFor(
    "return document.querySelectorAll('.book[data-movie]').length === 1 && !!document.querySelector('.book .cover.has-img img')?.naturalWidth",
    60000,
  );
  check(
    "ตัวที่ติดตั้ง อ่านโฟลเดอร์หนังขึ้นชั้น ปกโหลดได้ภายใต้กติกาความปลอดภัยของตัวจริง",
    shelfOk,
    await q("return [...document.querySelectorAll('.book[data-movie]')].map((b) => b.dataset.movie).join(' · ')"),
  );
  await c.shot(`${OUT}/01-ตัวที่ติดตั้ง-ชั้นวาง.png`, null, 0);

  // ปิดโปรแกรมระหว่างห่อเป็น MKV ไฟล์ใหญ่ (ผู้ช่วยตรวจโค้ดข้อ 2) · เดิมปิดทันที ไฟล์ .partial ค้าง · ตอนนี้ต้องรองานลบไฟล์ที่ทำค้างก่อนปิด
  // ไฟล์ใหญ่ราว 1.6 GB ต่อจากคลิปเดิมแบบไม่แปลงใหม่ (แบบตัวเทสขั้น 4) · สั่งปิดผ่านคำสั่งเดียวกับปุ่ม หยุดงานแล้วปิดโปรแกรม
  // ไดรฟ์เหลือน้อยใช้ไฟล์ 0.8 GB แทน งานต้องมีที่ทั้งไฟล์เดิมกับไฟล์ใหม่ ไม่งั้นโปรแกรมไม่เริ่มงาน ข้อนี้ไม่ได้เทสจริง (BUGS ข้อ 840.3)
  const st = statfsSync(MOVIES),
    copies = st.bavail * st.bsize > 4e9 ? 100 : 50;
  const big = join(MOVIES, "หนังยาว (2020).mp4");
  const list = join(TMP, "__list-install.txt");
  writeFileSync(
    list,
    Array.from(
      { length: copies },
      () => `file '${resolve("test-media", "สร้าง", "หนัง", "The Last Orchard (2022).mp4").replace(/\\/g, "/")}'`,
    ).join("\n"),
  );
  spawnSync(resolve("src-tauri", "tools", "ffmpeg.exe"), [
    "-v",
    "error",
    "-nostdin",
    "-n",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-c",
    "copy",
    big,
  ]);
  rmSync(list, { force: true });
  const bigSha = fileSha(big);
  const partials = () => readdirSync(MOVIES).filter((f) => f.endsWith(".partial"));
  const info = await inv("poster_open", { path: resolve("test-media", "สร้าง", "รูป", "poster.jpg") });
  await inv("poster_render", {
    req: {
      geo: {
        rotate: 0,
        flip: false,
        mode: "crop",
        x: info.crop[0],
        y: info.crop[1],
        w: info.crop[2],
        h: info.crop[3],
        pad: "#ffffff",
      },
      format: "jpg",
      quality: 90,
      choose: true,
      sizes: false,
    },
  });
  // จดผลของคำสั่งไว้ในหน้า ถ้างานล้มก่อนเริ่มเขียนไฟล์ จะรู้ว่าล้มเพราะอะไร (เดิมทิ้งผลเงียบ · ตกครั้งแรกรุ่น 0.10.5 ไม่เห็น .partial ภายใน 10 วินาที)
  c.evaluate(
    `window.__applyRes = null; window.__TAURI_INTERNALS__.invoke('poster_apply', { req: { path: ${JSON.stringify(big)}, output: 'mkv', checkSource: false, checkOutput: true, original: 'keep', drop: [] } }).then(() => { window.__applyRes = 'สำเร็จ'; }, (e) => { window.__applyRes = 'ล้ม ' + JSON.stringify(e); })`,
  ).catch(() => {});
  let sawPartial = false;
  const tApply = Date.now();
  for (let i = 0; i < 300 && !sawPartial; i++) {
    await sleep(100);
    sawPartial = partials().length > 0;
  }
  const applyNote = `เห็น .partial หลังสั่ง ${((Date.now() - tApply) / 1000).toFixed(1)} วินาที · ผลคำสั่งตอนนั้น ${await q("return String(window.__applyRes)").catch(() => "อ่านไม่ได้")}`;
  await sleep(300);
  const tClose = Date.now();
  await c.evaluate("window.__TAURI_INTERNALS__.invoke('force_close')").catch(() => {});
  const running = () => testProcs(false) !== "0";
  let closed = false;
  for (let i = 0; i < 60 && !closed; i++) {
    await sleep(500);
    closed = !running();
  }
  const closeSecs = ((Date.now() - tClose) / 1000).toFixed(1);
  check(
    "กด หยุดงานแล้วปิดโปรแกรม ระหว่างห่อเป็น MKV ไฟล์ใหญ่ · โปรแกรมรองานหยุดแล้วปิดเอง ไฟล์ที่ทำค้างถูกลบ ไม่มีไฟล์ใหม่ ไฟล์เดิม hash เท่าเดิม",
    sawPartial &&
      closed &&
      partials().length === 0 &&
      !existsSync(join(MOVIES, "หนังยาว (2020).mkv")) &&
      fileSha(big) === bigSha,
    `เห็น .partial ก่อนปิด ${sawPartial} · ${applyNote} · ปิดเองใน ${closeSecs} วินาที ${closed} · .partial ที่เหลือ ${partials().length}`,
  );
  await c.close?.();
}
testProcs(true);
await sleep(1500);

/* ---------- 3 ถอนการติดตั้งแบบเงียบ ไม่ลบไฟล์หนัง ---------- */
if (uninst) {
  spawnSync(join(DEST, uninst), ["/S"], { env, windowsVerbatimArguments: true, timeout: 300000 });
  // ตัวถอนของ NSIS คัดลอกตัวเองไปรันแยก รอจนไฟล์โปรแกรมหาย
  for (let i = 0; i < 120 && existsSync(join(DEST, exe ?? "x")); i++) await sleep(500);
  // ตัวถอนที่แยกไปรันลบทางลัดตามหลังไฟล์โปรแกรม รอจนตัวถอนจบจริง ไม่งั้นคืนทางลัดแล้วโดนลบซ้ำ (เจอ 11 พ.ย. 2569)
  for (let i = 0; i < 120; i++) {
    const n = spawnSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        "@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like '*\\~nsu*' }).Count",
      ],
      { encoding: "utf8" },
    ).stdout.trim();
    if (n === "0") break;
    await sleep(500);
  }
  await sleep(1500);
  const left = existsSync(DEST) ? readdirSync(DEST) : [];
  check(
    "ถอนการติดตั้งแบบเงียบ ไฟล์โปรแกรมกับเครื่องมือหายหมด",
    !existsSync(join(DEST, exe ?? "x")) && !existsSync(join(DEST, "tools", "ffmpeg.exe")),
    left.length ? `เหลือ ${left.join(" ")}` : "โฟลเดอร์ว่างหรือถูกลบ",
  );
  check(
    "ถอนการติดตั้งแล้ว ไฟล์หนังในโฟลเดอร์ชั้นวางยังอยู่ ค่า hash เท่าเดิม",
    existsSync(join(MOVIES, "Harbor Lights (2021).mkv")) && movieSha() === sha0,
    sha0.slice(0, 16),
  );
}

/* ---------- 4 คืนทางลัดกับรายการของตัวที่ติดตั้งไว้ ---------- */
// ข้อมูลชื่อเดิมของพี่กันต้องอยู่ที่เดิมครบ ตัวทดสอบห้ามย้าย (BUGS ข้อ 305)
check(
  "ข้อมูลชื่อเดิม com.pkh.movieshelf ของพี่กันอยู่ที่เดิม ตัวทดสอบไม่ได้ย้าย",
  OLD_DATA.every((d) => existsSync(d.p) === d.had),
  OLD_DATA.map((d) => `${d.p} ${d.had ? "มีก่อนเทส" : "ไม่มีก่อนเทส"} ${existsSync(d.p) ? "ยังอยู่" : "ไม่อยู่"}`).join(" · "),
);
const lnkOut = await restore();
const regBack = regBak.every((r) => (spawnSync("reg", ["query", r.k], { stdio: "ignore" }).status === 0) === r.had);
const confBack = confBak.every((x) => existsSync(x.p) === x.had && (!x.had || fileSha(x.p) === fileSha(x.file)));
// ทางลัดตรวจจากโปรเซสนอกแพ็กเกจ คือของจริงของพี่กัน
const lnkBack =
  !!lnkOut && lnkOut.length === lnkBak.length && lnkOut.every((l) => l.exists === l.had && (!l.had || l.same));
check(
  "คืนทางลัด รายการในหน้าถอนโปรแกรม ค่าที่จำโฟลเดอร์ และไฟล์ตั้งค่า ของตัวที่ติดตั้งไว้ในเครื่องให้เหมือนก่อนเทส",
  regBack && lnkBack && confBack,
  `รีจิสทรี ${regBack ? "เหมือนเดิม" : "ไม่เหมือน"} · ทางลัด ${lnkBack ? "เหมือนเดิม" : "ไม่เหมือน"} · ไฟล์ตั้งค่า ${confBack ? "เหมือนเดิม" : "ไม่เหมือน"} · สำรองอยู่ ${BAK}`,
);
if (regBack && lnkBack && confBack) rmSync(BAK, { recursive: true, force: true });

const pass = results.filter((r) => r.pass).length;
console.log(`\nผ่าน ${pass} จาก ${results.length}`);
// ผ่านครบ ลบโฟลเดอร์หนังเทส (มีไฟล์ 1.6 GB) กับโฟลเดอร์ที่ลง · ไม่ผ่านเก็บไว้ดู (เดิมค้างทุกรอบ ดิสก์ลูกเดียวกับ C เจอ 11 พ.ย. 2569)
if (pass === results.length) {
  rmSync(MOVIES, { recursive: true, force: true });
  rmSync(DEST, { recursive: true, force: true });
}
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 1));
process.exit(pass === results.length ? 0 : 1);
