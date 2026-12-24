// สร้างไฟล์เทส Dolby Vision กับ HDR10+ สี่ไฟล์ (แผน encode ชั้น 5.2) · เรียกจาก scripts/make-test-media.mjs --only=dynamic
// ffmpeg เขียนข้อมูลพวกนี้เองไม่ได้ จึงให้เทส Rust ตัวหนึ่งสร้างให้ ต้องคอมไพล์เทสก่อน ครั้งแรกราวสองนาที · สร้างเสร็จอ่านกลับด้วย ffprobe ทุกเฟรม
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { seenLight } from "../check-encode-dynamic/read-light.mjs";
import { DV_FROM, DYNAMIC_MEDIA, FRAMES, PLUS_FROM, dynamicMedia } from "./dynamic-files.mjs";
import { ENCODE_DIR } from "./encode-files.mjs";

const keys = Object.keys(DYNAMIC_MEDIA),
  force = process.argv.includes("--force");
mkdirSync(ENCODE_DIR, { recursive: true });
if (!force && keys.every((k) => existsSync(dynamicMedia(k)))) console.log("มีไฟล์ Dolby Vision ครบแล้ว ข้าม");
else {
  const cargo =
      "cargo test --manifest-path src-tauri/Cargo.toml --lib films_for_the_live_check -- --ignored --exact vencode::dynamic::tests::films_for_the_live_check",
    r = spawnSync(
      "node",
      [
        "scripts/heavy-guard.mjs",
        "--",
        "powershell.exe",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `. .\\dev.ps1; ${cargo}; exit $LASTEXITCODE`,
      ],
      { env: { ...process.env, MEDIKAMMER_SAMPLES: ENCODE_DIR }, stdio: "inherit", windowsHide: true },
    );
  if (r.status) process.exitCode = 1;
}
const rising = (from) => Array.from({ length: FRAMES }, (_, i) => from + i).join();
for (const key of keys) {
  const { name, dv, plus } = DYNAMIC_MEDIA[key];
  if (!existsSync(dynamicMedia(key))) {
    console.log(`✗ ${name} ไม่มีไฟล์`);
    process.exitCode = 1;
    continue;
  }
  const got = seenLight(dynamicMedia(key)),
    ok =
      got.dv.join() === (dv ? rising(DV_FROM) : got.dv.join()) &&
      got.plus.join() === (plus ? rising(PLUS_FROM) : got.plus.join());
  console.log(`${ok ? "✓" : "✗"} ${name} ${got.frames} เฟรม`);
  if (!ok) process.exitCode = 1;
}
