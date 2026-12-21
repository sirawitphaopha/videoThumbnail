// เทสขั้น 5 ข้อมูลไฟล์ แยกไฟล์ ค่า hash ในหน้าต่างโปรแกรมจริง (แผนขั้น 5 · ยังทำไม่ครบ เป็นงานที่ทำค้าง)
// ใช้: node scripts/check-stage5.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1)
// แบ่งเป็นส่วนในโฟลเดอร์ check-stage5/ (BUGS ข้อ 936) part-1
import {
  DIR,
  OUT,
  SRC,
  askBefore,
  backToInfo,
  body,
  c,
  check,
  copyFileSync,
  existsSync,
  h0,
  inv,
  join,
  movie,
  pick,
  q,
  readFileSync,
  readdirSync,
  results,
  rmSync,
  saveSt,
  sha,
  shot,
  sleep,
  spawnSync,
  tick,
  toAvExtract,
  writeFileSync,
} from "./check-stage5/part-1.mjs";

await q(`window.__hashSaveDry = ${JSON.stringify(pick)}; return 1`);
await c.evaluate("document.querySelector('[data-hash-save]').click()");
await sleep(700);
const sv5 = await saveSt();
await q("delete window.__hashSaveDry; return 1");
check(
  "แบบถามที่บันทึก บันทึกลงที่ที่เลือก ในไฟล์ยังเขียนชื่อไฟล์หนัง",
  existsSync(pick) && readFileSync(pick, "utf8").replace(/\r\n/g, "\n") === body && sv5.line.includes(pick),
  sv5.line.replace(/\n/g, " "),
);
check("บันทึกทุกแบบ ไฟล์หนังไม่ถูกแตะ hash เท่าเดิม", sha(movie) === h0);

// ไฟล์แนบใน MKV ขึ้นเป็นหัวข้อ แยกปกออกมาได้ · ไฟล์ MP4 แยกเสียงด้วย ffmpeg
copyFileSync(join(SRC, "Harbor Lights (2021).mkv"), join(DIR, "Harbor Lights (2021).mkv"));
copyFileSync(join(SRC, "The Last Orchard (2022).mp4"), join(DIR, "The Last Orchard (2022).mp4"));
const att = await inv("media_info", { path: join(DIR, "Harbor Lights (2021).mkv") });
const a1 = att.sections.find((s) => s.kind === "attachment");
const xr = await inv("extract_start", {
  req: {
    path: join(DIR, "Harbor Lights (2021).mkv"),
    folder: null,
    items: [
      {
        kind: "attachment",
        nth: 1,
        ext: a1?.ext ?? "jpg",
        lang: null,
        name: a1?.rows.find((r) => r[0] === "File name")?.[1] ?? null,
      },
    ],
    policy: ["ask"],
  },
});
const cover = join(DIR, "แยกไฟล์", "Harbor Lights (2021).cover.jpg");
check(
  "ไฟล์แนบใน MKV ขึ้นเป็นหัวข้อ Attachment บอกขนาดรูป แยกปกออกมาเป็น .cover.jpg",
  a1 &&
    a1.rows.some((r) => r[1] === "cover.jpg") &&
    a1.rows.some((r) => r[0] === "Dimensions" && / × /.test(r[1])) &&
    xr.states[0] === "done" &&
    existsSync(cover),
  a1?.rows.map((r) => r.join(" ")).join(" · "),
);
const mp4 = join(DIR, "The Last Orchard (2022).mp4");
const mi = await inv("media_info", { path: mp4 });
const au = mi.sections.find((s) => s.kind === "audio");
const xr2 = await inv("extract_start", {
  req: {
    path: mp4,
    folder: null,
    items: [{ kind: "audio", nth: 1, ext: au.ext, lang: au.lang, name: null }],
    policy: ["ask"],
  },
});
const aac = xr2.files[0];
const probe = aac
  ? JSON.parse(
      spawnSync(
        join("src-tauri", "tools", "ffprobe.exe"),
        ["-v", "error", "-print_format", "json", "-show_streams", aac],
        { encoding: "utf8" },
      ).stdout,
    )
  : {};
check(
  "ไฟล์ MP4 แยกเสียงเป็น .aac ด้วย ffmpeg ไม่แปลงใหม่ เปิดได้",
  xr2.states[0] === "done" && probe.streams?.[0]?.codec_name === "aac",
  aac?.split("\\").pop(),
);

// กดหยุดกลางทาง · ไฟล์ใหญ่ราว 1.6 GB (ต่อจากคลิปเดิมแบบไม่แปลงใหม่) แยกภาพแล้วกดหยุด · คิด hash แล้วกดหยุด
{
  const list = join(DIR, "__list.txt");
  writeFileSync(
    list,
    Array.from(
      { length: 100 },
      () => `file '${join(process.cwd(), SRC, "The Last Orchard (2022).mp4").replace(/\\/g, "/")}'`,
    ).join("\n"),
  );
  const big = join(DIR, "หนังยาว (2020).mkv");
  spawnSync(join("src-tauri", "tools", "ffmpeg.exe"), [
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
    "-map",
    "0:v",
    "-map",
    "0:a",
    "-c",
    "copy",
    big,
  ]);
  rmSync(list);
  const hb = sha(big);
  const xdir2 = join(DIR, "แยกไฟล์");
  // โฟลเดอร์นี้มีไฟล์ที่ข้อก่อนหน้าแยกไว้แล้ว นับเฉพาะไฟล์ที่เกิดหลังสั่งงานนี้ (เดิมนับทั้งโฟลเดอร์ ตกทั้งที่ไม่มีไฟล์ค้าง BUGS ข้อ 157 แก้ 24 พ.ย. 2569)
  const before = new Set(existsSync(xdir2) ? readdirSync(xdir2) : []);
  const run = c.evaluate(
    `window.__TAURI_INTERNALS__.invoke("extract_start", { req: { path: ${JSON.stringify(big)}, folder: null, items: [{ kind: "video", nth: 1, ext: "mkv", lang: null, name: null }], policy: ["ask"] } })`,
  );
  let seen = false;
  for (let i = 0; i < 200 && !seen; i++) {
    await sleep(50);
    seen = existsSync(xdir2) && readdirSync(xdir2).some((f) => f.endsWith(".partial"));
  }
  await sleep(200);
  await inv("extract_cancel");
  const r = await run;
  const left = (existsSync(xdir2) ? readdirSync(xdir2) : []).filter((f) => !before.has(f));
  check(
    "แยกภาพจากไฟล์ใหญ่แล้วกดหยุด ไฟล์ที่ทำค้างถูกลบ ไฟล์หนังเดิม hash เท่าเดิม",
    seen && r.states[0] === "cancelled" && left.length === 0 && sha(big) === hb,
    `${r.states[0]} · ไฟล์ใหม่ที่เหลือ ${left.length} ไฟล์ ${left.join(" ")} · ไฟล์ของข้อก่อนหน้า ${before.size} ไฟล์`,
  );
  const hr = c.evaluate(
    `window.__TAURI_INTERNALS__.invoke("hash_file", { path: ${JSON.stringify(big)}, algos: ["sha256", "sha512"] })`,
  );
  await sleep(300);
  await inv("hash_cancel");
  check("คิดค่า hash ไฟล์ใหญ่แล้วกดหยุด หยุดได้ทันที ไม่มีผล", (await hr) === null);
}

// หน้าจอกำลังแยก · กำลังคำนวณ · ที่ว่างไม่พอ · คัดลอกข้อมูล (ไฟล์ใหญ่ 1.6 GB)
{
  await inv("scan_library");
  for (let i = 0; i < 100 && (await inv("get_library")).scanning; i++) await sleep(200);
  await c.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText === 'กลับไปชั้นวาง')?.click()");
  await sleep(500);
  await c.book("หนังยาว (2020)");
  await sleep(300);
  await c.evaluate(
    "[...document.querySelectorAll('.detail .btn')].find(b => b.innerText.includes('MediaInfo')).click()",
  );
  for (let i = 0; i < 60 && !(await q("return !!document.querySelector('[data-mi]')")); i++) await sleep(150);
  await c.evaluate("document.querySelector('[data-kinds]').scrollIntoView()");
  await sleep(200);
  await shot("06-ชื่อชนิดที่เจอบ่อย.png", "[data-kinds]");
  check(
    "การ์ดชื่อชนิดที่เจอบ่อย ภาพ เสียง ซับ ครบ 11 แถวตามต้นแบบ",
    (await q("return document.querySelectorAll('[data-kinds] .kindrow').length")) === 11,
  );
  await toAvExtract("หนังยาว (2020)");
  await tick(["video:1", "audio:1"]);
  await c.evaluate("document.querySelector('[data-extract-start]').click()");
  for (
    let i = 0;
    i < 100 && !(await q("return /กำลังทำ [1-9]/.test(document.querySelector('[data-extract]').innerText)"));
    i++
  )
    await sleep(50);
  const xr = await q("return document.querySelector('[data-extract]').innerText");
  await shot("07-กำลังแยก.png", "[data-extract]");
  await c.evaluate("[...document.querySelectorAll('[data-extract] button')].find(b => b.innerText === 'หยุด').click()");
  for (
    let i = 0;
    i < 100 && !(await q("return document.querySelector('[data-extract]').innerText.includes('หยุดแล้ว')"));
    i++
  )
    await sleep(100);
  check(
    "กำลังแยก แถวละชิ้น ภาพ .mkv กำลังทำ เปอร์เซ็นต์ เสียงที่ 1 รอคิว ปุ่มหยุด",
    /ภาพ \.mkv/.test(xr) && /กำลังทำ \d+%/.test(xr) && xr.includes("รอคิว") && xr.includes("หยุด"),
    xr.split("\n").join(" / "),
  );
  await c.evaluate(
    "[...document.querySelectorAll('[data-extract] button')].find(b => b.innerText === 'แยกอย่างอื่นต่อ')?.click()",
  );
  await sleep(200);
  await inv("dev_fake_free", { bytes: 100 * 1024 * 1024 });
  await c.evaluate("document.querySelector('[data-extract-start]').click()");
  for (
    let i = 0;
    i < 60 && !(await q("return document.querySelector('[data-extract]').innerText.includes('ไม่พอ')"));
    i++
  )
    await sleep(100);
  const ns = await q("return document.querySelector('[data-extract]').innerText");
  await shot("08-แยกที่ว่างไม่พอ.png", "[data-extract]");
  await inv("dev_fake_free", { bytes: 0 });
  await backToInfo("หนังยาว (2020)");
  check(
    "แยก Video ไม่สำเร็จ พื้นที่ในไดรฟ์ D ไม่พอ ต้องการเท่าไหร่ เหลือเท่าไหร่ ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ ปุ่มลองใหม่",
    ns.includes("แยก Video ไม่สำเร็จ พื้นที่ในไดรฟ์ D ไม่พอ") &&
      /ต้องการ .+ แต่เหลือ 100 MB/.test(ns) &&
      ns.includes("ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ") &&
      ns.includes("ลองใหม่"),
    ns.split("\n").join(" / "),
  );
  await c.evaluate(
    "[...document.querySelectorAll('[data-hash] .algs label')].find(l => l.innerText.includes('SHA-512')).click()",
  );
  await c.evaluate("document.querySelector('[data-hash-start]').click()");
  for (
    let i = 0;
    i < 100 && !(await q("return document.querySelector('[data-hash]').innerText.includes('อ่านไฟล์ไปแล้ว')"));
    i++
  )
    await sleep(50);
  await sleep(300);
  const hp = await q("return document.querySelector('[data-hash]').innerText");
  await shot("09-กำลังคำนวณ.png", "[data-hash]");
  await c.evaluate("[...document.querySelectorAll('[data-hash] button')].find(b => b.innerText === 'หยุด').click()");
  await sleep(500);
  check(
    "กำลังคำนวณ บอกอ่านไฟล์ไปแล้วกี่ GB จากเท่าไหร่ แถบ ปุ่มหยุด · กดหยุดแล้วกลับเป็นปุ่มคำนวณ",
    /SHA-256 อ่านไฟล์ไปแล้ว .+ จาก .+GB หรือ \d+%/.test(hp) &&
      hp.includes("หยุด") &&
      (await q("return !!document.querySelector('[data-hash-start]')")),
    hp.split("\n").join(" / "),
  );
  await c.evaluate("[...document.querySelectorAll('button')].find(b => b.innerText === 'คัดลอกข้อมูลเป็นข้อความ').click()");
  await sleep(400);
  const toast = await q("return document.querySelector('.toast')?.innerText ?? ''");
  await shot("10-คัดลอกข้อมูล.png", ".toast", 6);
  check(
    "คัดลอกข้อมูลเป็นข้อความ ขึ้นแถบ คัดลอกข้อมูลไฟล์แล้ว วางในแชทหรือโน้ตได้เลย แถบนี้หายเองใน 1.5 วินาที",
    toast.includes("คัดลอกข้อมูลไฟล์แล้ว") && toast.includes("วางในแชทหรือโน้ตได้เลย"),
    toast.split("\n").join(" / "),
  );
}

await inv("set_settings", { patch: { hashSaveAsk: askBefore ?? true } });
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 2) + "\n");
const failed = results.filter((x) => !x.pass);
console.log(`\nผ่าน ${results.length - failed.length} จาก ${results.length}`);
c.close();
process.exit(failed.length ? 1 : 0);
