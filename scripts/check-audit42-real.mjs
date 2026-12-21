// ตัวตรวจ AUDIT ข้อ 42 ในโปรแกรมจริง กดเปลี่ยนรูปแล้วยกเลิกหน้าครอป รูปโปสเตอร์ที่กดใช้ไว้เดิมยังอยู่ และกดเริ่มแล้วได้รูปเดิมลงไฟล์
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit42-real.mjs
// ลอกหนังทดสอบไป D:\dev\tmp\ชั้นเทสโปสเตอร์ ทำรูปเดิม (แดง) กับรูปใหม่ (น้ำเงิน) ด้วย ffmpeg · ส่งการลากไฟล์ผ่าน plugin:event|emit แบบที่ Windows ส่ง
// ตั้งไฟล์เดิมเป็นเก็บไว้ชั่วคราว คืนค่าตั้งเดิม โหลดหน้าใหม่ แล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  DIR = "D:\\dev\\tmp\\ชั้นเทสโปสเตอร์",
  MOV = `${DIR}\\โปสเตอร์ (2025).mkv`,
  IMG = `${DIR}\\รูป`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(IMG, { recursive: true });
copyFileSync("D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv", MOV);
for (const [n, col] of [
  ["รูปเดิม", "red"],
  ["รูปใหม่", "blue"],
])
  execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${col}:s=600x900:d=1`,
    "-frames:v",
    "1",
    `${IMG}\\${n}.jpg`,
  ]);
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
// ลากไฟล์มาวางกลางชิ้นที่เลือก ตำแหน่งเป็นพิกเซลจริงของจอแบบที่ Windows ส่ง
const dropOn = async (sel, path) => {
  const pos = await ev((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect();
    return r ? { x: (r.left + r.width / 2) * devicePixelRatio, y: (r.top + r.height / 2) * devicePixelRatio } : null;
  }, sel);
  if (!pos) throw new Error("หาช่อง " + sel + " ไม่เจอ");
  await ev(
    (p, pos) =>
      window.__TAURI_INTERNALS__.invoke("plugin:event|emit", {
        event: "tauri://drag-drop",
        payload: { paths: [p], position: pos },
      }),
    path,
    pos,
  );
};
const cardName = () => ev(() => document.querySelector(".ppinfo")?.innerText.split("\n")[0] ?? null);
// สีกลางภาพของปกที่แนบในไฟล์
const coverColor = (file) => {
  const j = JSON.parse(execFileSync(`${T}/mkvmerge.exe`, ["-J", file]).toString("utf8"));
  const a =
    (j.attachments ?? []).find(
      (x) => x.content_type?.startsWith("image/") && /cover/i.test(x.file_name) && !/small|land/i.test(x.file_name),
    ) ?? (j.attachments ?? []).find((x) => x.content_type?.startsWith("image/"));
  if (!a) return { names: (j.attachments ?? []).map((x) => x.file_name) };
  const out = `${DIR}\\ปกที่แนบ.jpg`;
  execFileSync(`${T}/mkvextract.exe`, [file, "attachments", `${a.id}:${out}`], { stdio: "ignore" });
  const px = execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    out,
    "-vf",
    "scale=1:1",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
  return { name: a.file_name, rgb: [...px.subarray(0, 3)], names: j.attachments.map((x) => x.file_name) };
};
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { originalAfter: "keep" } });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ใส่โปสเตอร์")
      ?.click(),
  );
  await waitFor(() => !!document.querySelector('[data-drop="movie"]'));
  // ตัวรับการลากของหน้าลงทะเบียนหลังหน้าขึ้นจอเล็กน้อย ส่งซ้ำจนหนังขึ้น
  let movieIn = false;
  for (let i = 0; i < 5 && !movieIn; i++) {
    await sleep(800);
    await dropOn('[data-drop="movie"]', MOV);
    movieIn = await waitFor(() => !!document.querySelector(".vfile"), 6000);
  }
  check("ลากหนังมาวาง ช่องไฟล์หนังขึ้นชื่อหนัง", movieIn);
  // รูปแรก กดใช้
  await dropOn('[data-drop="poster"]', `${IMG}\\รูปเดิม.jpg`);
  const crop1 = await waitFor(() => !!document.querySelector("[data-use]"), 20000);
  await sleep(500);
  await ev(() => document.querySelector("[data-use]")?.click());
  await waitFor(() => !document.querySelector("[data-use]") && !!document.querySelector(".ppinfo"), 15000);
  await sleep(500);
  console.log(
    "   ช่องหนัง",
    JSON.stringify(
      await ev(() => ({
        vfile: !!document.querySelector(".vfile"),
        drop: !!document.querySelector('.drop[data-drop="movie"]'),
      })),
    ),
  );
  const n0 = await cardName();
  check("กดใช้รูปเดิมแล้ว การ์ดขึ้นชื่อรูปเดิม", crop1 && n0 === "รูปเดิม.jpg", String(n0));
  // ลากรูปใหม่มาวางทับ หน้าครอปขึ้น กดยกเลิก
  await dropOn(".ppinfo", `${IMG}\\รูปใหม่.jpg`);
  console.log(
    "   ช่องหนัง",
    JSON.stringify(
      await ev(() => ({
        vfile: !!document.querySelector(".vfile"),
        drop: !!document.querySelector('.drop[data-drop="movie"]'),
      })),
    ),
  );
  const crop2 = await waitFor(() => !!document.querySelector("[data-use]"), 20000);
  await sleep(500);
  await ev(() => [...document.querySelectorAll(".dlg button")].find((b) => b.innerText.trim() === "ยกเลิก")?.click());
  await waitFor(() => !document.querySelector("[data-use]"), 10000);
  await sleep(800);
  console.log(
    "   ช่องหนัง",
    JSON.stringify(
      await ev(() => ({
        vfile: !!document.querySelector(".vfile"),
        drop: !!document.querySelector('.drop[data-drop="movie"]'),
      })),
    ),
  );
  const n1 = await cardName();
  const again = await inv("poster_restore");
  check(
    "AUDIT 42 เปลี่ยนรูปแล้วยกเลิกหน้าครอป การ์ดกลับเป็นรูปเดิม และไม่มีของค้างให้คืนอีก",
    crop2 && n1 === "รูปเดิม.jpg" && again === false,
    JSON.stringify({ crop2, n1, again }),
  );
  // กดเริ่ม ได้รูปเดิมลงไฟล์
  await waitFor(() => {
    const b = document.querySelector("[data-start]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 20000);
  await ev(() => document.querySelector("[data-start]")?.click());
  console.log(
    "   ปุ่มเริ่ม",
    JSON.stringify(
      await ev(() => {
        const b = document.querySelector("[data-start]");
        return b ? { dis: b.getAttribute("aria-disabled"), title: b.title, text: b.innerText } : null;
      }),
    ),
  );
  await waitFor(() => !!document.querySelector('[data-run="done"],[data-run="failed"]'), 120000);
  const run = await ev(() => document.querySelector("[data-run]")?.dataset.run);
  if (run !== "done")
    console.log(
      "   หน้าตอนนี้",
      await ev(() => document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 600)),
    );
  const out = existsSync(MOV)
    ? MOV
    : readdirSync(DIR)
        .filter((f) => /\.mkv$/i.test(f))
        .map((f) => `${DIR}\\${f}`)[0];
  const col = run === "done" && out ? coverColor(out) : null;
  console.log("   ผลงาน", run, out, JSON.stringify(col));
  check(
    "AUDIT 42 กดเริ่มแล้วปกที่แนบในไฟล์เป็นรูปเดิม (แดง) ไม่ใช่รูปใหม่ (น้ำเงิน)",
    run === "done" && !!col?.rgb && col.rgb[0] > 180 && col.rgb[2] < 80,
    JSON.stringify(col?.rgb ?? col),
  );
} finally {
  await inv("set_settings", { patch: { originalAfter: before.originalAfter } });
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
