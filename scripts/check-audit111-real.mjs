// ตัวตรวจ AUDIT ข้อ 111 ในโปรแกรมจริง ติ๊กพื้นหลังโปร่งใสแล้วบันทึกหน้าความถี่ (พื้นมืด) ต้องได้พื้นทึบ ไม่เจาะตัวหนังสือขาวเป็นรูใส · หน้ารูปคลื่น (พื้นสว่าง) พื้นยังใส
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit111-real.mjs · ไฟล์เสียง D:\dev\tmp\ชั้นเทสแรม\เสียง 7.1.flac · คืนค่าตั้ง graphImg กับรายการเปิดล่าสุดตอนจบ
import { existsSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสแรม",
  OUT = `${D}\\รูปใส`,
  F = `${D}\\เสียง 7.1.flac`,
  FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe",
  FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
if (!existsSync(F)) {
  console.log("ยังไม่มีไฟล์ " + F);
  process.exit(2);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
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
// สัดส่วนจุดที่ใสเกือบหมด (alpha < 20) ทั้งรูป
const clearShare = (p) => {
  const b = execFileSync(FF, [
    "-v",
    "error",
    "-i",
    p,
    "-vf",
    "scale=400:-2",
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-",
  ]);
  let n = 0,
    t = 0;
  for (let i = 3; i < b.length; i += 4) {
    t++;
    if (b[i] < 20) n++;
  }
  return n / t;
};
const before = (await inv("get_settings")).settings,
  gi0 = before.graphImg;
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
const saveView = async (view) => {
  const n0 = readdirSync(OUT).length;
  await c.click(`[data-view="${view}"]`);
  await sleep(1500);
  await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 120000);
  await c.click("[data-graphsave]");
  for (let i = 0; i < 200 && readdirSync(OUT).length <= n0; i++) await sleep(300);
  await sleep(800);
  const f = readdirSync(OUT)
    .filter((x) => !x.startsWith("."))
    .map((x) => `${OUT}\\${x}`)
    .sort((a, b) => a.localeCompare(b))
    .find((x) => !x.includes("~"));
  return readdirSync(OUT).length > n0
    ? (readdirSync(OUT)
        .map((x) => `${OUT}\\${x}`)
        .find((x) => (view === "spek" ? /ความถี่/ : /รูปคลื่น/).test(x)) ?? f)
    : null;
};
try {
  await inv("set_settings", {
    patch: {
      graphImg: {
        ...gi0,
        width: 1600,
        format: "png",
        bits: 8,
        transparent: true,
        ask: false,
        dirMode: "folder",
        dir: OUT,
      },
    },
  });
  await c.evaluate(
    `localStorage.setItem("graph-recent", JSON.stringify([{ path: ${JSON.stringify(F)}, name: "เสียง 7.1.flac", size: 571313019, duration: 600, audioOnly: true, layout: "7.1", at: Date.now() }])); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง")
      ?.click(),
  );
  await sleep(800);
  await c.click('[data-graphrecentpick="เสียง 7.1.flac"]');
  await waitFor(() => {
    const b = document.querySelector("[data-graphsave]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 180000);
  const spek = await saveView("spek");
  const wave = await saveView("wave");
  const pf = (p) =>
    p
      ? execFileSync(FP, ["-v", "error", "-show_entries", "stream=pix_fmt", "-of", "csv=p=0", p]).toString().trim()
      : "";
  const cs = spek ? clearShare(spek) : -1,
    cw = wave ? clearShare(wave) : -1;
  console.log(
    `   ความถี่ ${spek} ${pf(spek)} ใส ${(cs * 100).toFixed(1)}% · รูปคลื่น ${wave} ${pf(wave)} ใส ${(cw * 100).toFixed(1)}%`,
  );
  check(
    "AUDIT 111 หน้าความถี่พื้นมืด ติ๊กพื้นโปร่งใสแล้วพื้นยังทึบ ไม่เจาะเป็นรูใส",
    !!spek && cs >= 0 && cs < 0.02,
    `ใส ${(cs * 100).toFixed(1)}%`,
  );
  check("AUDIT 111 หน้ารูปคลื่นพื้นสว่าง ติ๊กพื้นโปร่งใสแล้วพื้นใส", !!wave && cw > 0.3, `ใส ${(cw * 100).toFixed(1)}%`);
} finally {
  await inv("set_settings", { patch: { graphImg: gi0 } });
  await c.evaluate(
    `${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; location.reload(); true`,
  );
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
