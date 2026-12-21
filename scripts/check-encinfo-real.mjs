// ตัวตรวจร่องรอยตัวเข้ารหัสกับตรวจ FLAC MD5 ในโปรแกรมจริง (BUGS ข้อ 164.2)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน สร้างไฟล์ทดสอบใน D:\dev\tmp\ชั้นเทสตัวเข้ารหัส (flac มี MD5 ไม่มี MD5 และ MD5 เสีย · LAME V0 กับ 320 · qaac TVBR · refalac · AAC ของ ffmpeg) แล้ว node scripts/check-encinfo-real.mjs
// อ่านอย่างเดียว ไม่เขียนไฟล์
import { existsSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสตัวเข้ารหัส";
if (!existsSync(D)) {
  console.log("ยังไม่มีไฟล์ทดสอบใน " + D);
  process.exit(2);
}
const c = await connect();
const inv = (cmd, args = {}) =>
  c
    .evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`)
    .catch((e) => ({ error: String(e).slice(0, 200) }));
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
const enc = async (f) => {
  const r = await inv("audio_encoder_info", { path: `${D}\\${f}` });
  return Array.isArray(r) ? (r[0] ?? {}) : r;
};
const txt = (e) => [e.library, e.settings, e.app, e.mode, e.hint].filter(Boolean).join(" | ");

const fm = await enc("md5 มี.flac"),
  fn = await enc("md5 ไม่มี.flac");
check(
  "164.2 FLAC ที่ฝัง MD5 อ่านได้ชื่อ libFLAC และค่า MD5 ไม่ใช่ศูนย์",
  /flac/i.test(fm.library ?? "") && /^[0-9a-f]{32}$/.test(fm.md5 ?? "") && !/^0+$/.test(fm.md5),
  `${txt(fm)} md5 ${fm.md5}`,
);
check("164.2 FLAC ที่ไม่ได้ฝัง MD5 บอกว่าไม่มี (ศูนย์ทั้งหมดหรือว่าง)", !fn.md5 || /^0+$/.test(fn.md5), `${txt(fn)} md5 ${fn.md5}`);
const vm = await inv("flac_verify", { path: `${D}\\md5 มี.flac` }),
  vn = await inv("flac_verify", { path: `${D}\\md5 ไม่มี.flac` }),
  vb = await inv("flac_verify", { path: `${D}\\md5 เสีย.flac` });
console.log("   ผลตรวจ MD5", JSON.stringify({ มี: vm, ไม่มี: vn, เสีย: vb }).slice(0, 600));
const okOf = (v) => v?.ok ?? v?.match ?? v?.pass ?? v?.status === "ok";
check("164.2 ตรวจ FLAC MD5 ไฟล์ดีผ่าน", okOf(vm) === true, JSON.stringify(vm));
check("164.2 ตรวจ FLAC MD5 ไฟล์ที่ไม่ได้ฝังบอกว่าตรวจไม่ได้ ไม่ใช่ผ่าน", okOf(vn) !== true, JSON.stringify(vn));
check(
  "164.2 ตรวจ FLAC MD5 ไฟล์ที่ข้อมูลเสียงเพี้ยนไม่ผ่าน",
  okOf(vb) !== true && !vb?.error?.includes?.("not allowed"),
  JSON.stringify(vb),
);
const l0 = await enc("lame V0.mp3"),
  l3 = await enc("lame 320.mp3");
check(
  "164.2 MP3 LAME V0 อ่านได้ LAME โหมด VBR",
  /lame/i.test(l0.library ?? "") && /vbr/i.test(`${l0.mode} ${l0.hint}`),
  txt(l0),
);
check(
  "164.2 MP3 LAME 320 อ่านได้ LAME โหมด CBR",
  /lame/i.test(l3.library ?? "") && /cbr/i.test(`${l3.mode} ${l3.hint}`),
  txt(l3),
);
const qa = await enc("qaac tvbr.m4a"),
  ff = await enc("ffmpeg aac.m4a"),
  al = await enc("refalac alac.m4a");
// qaac ใช้ CoreAudioToolbox ของ Apple เครื่องที่ไม่ได้ลง iTunes สร้างไฟล์นี้ไม่ได้ ข้ามแบบบอกตรง ๆ
if (!existsSync(`${D}\\qaac tvbr.m4a`)) console.log("⏭ 164.2 AAC ของ qaac ข้าม เครื่องนี้ไม่มี CoreAudioToolbox ของ Apple");
else
  check(
    "164.2 AAC ของ qaac อ่านได้ชื่อ qaac กับ CoreAudioToolbox",
    /qaac/i.test(txt(qa)) && /coreaudio/i.test(txt(qa)),
    txt(qa),
  );
check("164.2 AAC ของ ffmpeg อ่านได้ Lavf หรือ Lavc", /lav[fc]/i.test(txt(ff)), txt(ff));
check("164.2 ALAC ของ refalac อ่านได้ชื่อ refalac", /refalac|qaac/i.test(txt(al)), txt(al));
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
