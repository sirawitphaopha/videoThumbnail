// เพิ่ม exe จริงทีละตัว รู้เองว่าเป็นตัวไหนรุ่นไหน และไม่รับไฟล์ที่ใช้ไม่ได้ (แผน encode ชั้น 3.2)
import { statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ENCODERS, NOT_ADDS, WANTED, findReal, saysVersion } from "./live-media.mjs";

const add = async (w, path) => {
  const from = Date.now(),
    answer = await w.invoke("venc_exe_add", { path });
  return { ...answer, seconds: (Date.now() - from) / 1000 };
};

/** คืนตัวที่รับแล้ว พร้อมข้อมูลของโปรแกรมในช่อง exe */
export async function addAll(w) {
  const { check } = w,
    real = findReal(w.TEMP).filter((e) => {
      if (!e.path) console.log(`  ข้าม ${e.key} ไม่มีไฟล์ใน ${ENCODERS} ยังไม่ได้ลองตัวนี้`);
      return e.path;
    });
  check(
    `มี exe ให้ลองครบ ${WANTED.length} ตัว`,
    real.length === WANTED.length,
    real.map((e) => e.key),
  );
  for (const e of real) {
    const { exe, why, seconds } = await add(w, e.path);
    if (!check(`${e.key} ลองแล้วรับเข้ารายชื่อ`, exe && !why, why)) continue;
    e.exe = exe;
    console.log(`  ${exe.name} ${exe.version} ใช้เวลาลอง ${seconds.toFixed(1)} วินาที`);
    check(`${e.key} รู้เองว่าเป็นชนิดไหน`, exe.codec === e.codec, exe.codec);
    check(`${e.key} รุ่นตรงกับที่ exe บอกเอง`, exe.version.length > 2 && saysVersion(e).includes(exe.version), exe.version);
    check(`${e.key} บอกถูกว่าแก้เพิ่มจากต้นฉบับหรือไม่`, exe.mod === !!e.adds, exe.mod);
    const right = e.adds
      ? e.adds.every((a) => exe.adds.includes(a)) && !exe.adds.some((a) => NOT_ADDS.includes(a))
      : !exe.adds.length;
    check(`${e.key} ค่าที่มีเพิ่มถูกต้อง`, right, exe.adds);
    const { size } = statSync(e.path);
    check(`${e.key} จดขนาดไฟล์ไว้ถูก`, exe.bytes === size, [exe.bytes, size]);
  }
  const mine = real.filter((e) => e.exe),
    rows = (await w.list()).filter((x) => mine.some((e) => e.exe.id === x.exe.id));
  check("ทุกตัวขึ้นในรายชื่อและใช้ได้", rows.length === mine.length && rows.every((x) => x.state === "ready"), rows.length);
  return mine;
}

/** ไม่ลองกับโปรแกรมที่มีหน้าต่าง ถ้าโปรแกรมรันมันจริงหน้าต่างจะขึ้นจอ */
export async function refuseAll(w) {
  const fake = join(w.TEMP, "x265.exe");
  writeFileSync(fake, "ไฟล์นี้ไม่ใช่โปรแกรม");
  for (const [name, path] of [
    ["ไฟล์ข้อความที่ตั้งชื่อเป็น exe", fake],
    ["โปรแกรมอื่นที่ไม่ใช่ตัวเข้ารหัสวิดีโอ", "src-tauri/tools/flac.exe"],
    ["H.266 ที่ใช้ผ่านท่อไม่ได้", join(ENCODERS, "vvenc/vvencapp.exe")],
    ["ที่อยู่ที่ไม่มีไฟล์", join(w.TEMP, "ไม่มี", "x265.exe")],
  ]) {
    const before = (await w.list()).length,
      { exe, why, seconds } = await add(w, resolve(path)).catch((e) => ({
        exe: "โยนข้อผิดพลาด",
        why: e.message,
        seconds: 0,
      }));
    w.check(`ไม่รับ ${name} พร้อมเหตุผลภาษาไทย`, exe === null && w.THAI.test(why), { exe, why });
    w.check(`ไม่รับ ${name} รายชื่อไม่เพิ่ม ตอบในสามสิบวินาที`, (await w.list()).length === before && seconds < 30, seconds);
  }
}
