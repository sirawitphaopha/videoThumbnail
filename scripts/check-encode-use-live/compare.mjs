// ฉากของข้อ 46 ถึง 58 ในรายงานตรวจ encode ส่วนที่ลองกับหนังสร้างเองได้ในคิว (BUGS ข้อ 1243) · หนังซ้ำ ข้ามเพลง กับรวมฉาก มีตัวลองของหน้าตัวเอง
import { spawnSync } from "node:child_process";
import { join } from "node:path";

/** ภาพสองไฟล์เหมือนกันแค่ไหน เดซิเบล เหมือนทุกจุดคือ Infinity */
function alike(a, b) {
  const r = spawnSync(
    join("src-tauri", "tools", "ffmpeg.exe"),
    ["-hide_banner", "-i", a, "-i", b, "-lavfi", "psnr", "-f", "null", "-"],
    { encoding: "utf8", windowsHide: true },
  );
  return Number((/average:(\S+)/.exec(r.stderr)?.[1] ?? "0").replace("inf", "Infinity"));
}

/** ข้อ 50 ตัดช่วงไว้ ห้องลองค่าใช้เฉพาะฉากในช่วง */
export async function insideTheCut({ t, check, spec, films }) {
  const path = films.plain("ตัดช่วง.mkv", 40),
    cut = [12.3, 27.8],
    scenes = await t.invoke("lab_scenes", { path, cut });
  check(
    "ข้อ 50 ทุกฉากอยู่ในช่วงที่ตัด",
    scenes.length > 0 && scenes.every((s) => s.from >= cut[0] - 0.001 && s.to <= cut[1] + 0.001),
    scenes.map((s) => [s.from, s.to]),
  );
  const said = await t
    .invoke("lab_run", {
      id: "claire-cut",
      path,
      spec: spec(),
      vary: { field: "rate.crf", values: ["30"] },
      scenes: [{ ...scenes[0], from: 2, to: 4 }],
      scores: [],
      job: { src: path, spec: spec(), cut, outDir: "", name: "", tracks: [], crop: null, burn: null, zones: [] },
    })
    .then(
      () => "ลองได้",
      (e) => String(e?.message ?? e),
    );
  check("ข้อ 50 ฉากนอกช่วงไม่เริ่ม และบอกว่าฉากไหน", said.includes("ฉากที่ 1 อยู่นอกช่วงที่ตัดไว้"), said);
}

/** ข้อ 49 หนังเรื่องเดียวกันที่ 24 กับ 60 เฟรม ทุกเฟรมของต้นฉบับต้องได้ภาพเดียวกันจากอีกไฟล์ ไม่ว่าไฟล์ไหนเป็นต้นฉบับ */
export async function sixtyFrames({ t, check, films }) {
  const slow = films.plain("ต้นฉบับ24.mkv", 3),
    fast = films.make("เพิ่มเป็น60.mkv", "-i @ -vf fps=60 -an -c:v libx264 -preset ultrafast -crf 10", [slow]),
    { files } = await t.invoke("cmp_open", { paths: [slow, fast] });
  for (const [base, rate, frames] of [
    [slow, 24, [1, 2, 3, 7, 11, 25, 40, 61]],
    [fast, 60, [1, 2, 3, 4, 5, 7, 8, 62, 63, 100]],
  ]) {
    const set = { id: "", name: "", frames: [], at: 0, base, files },
      wrong = [];
    for (const n of frames) {
      const one = (path) => t.invoke("cmp_frame", { set, at: n / rate, path }),
        near = alike((await one(slow)).file, (await one(fast)).file);
      if (near < 35) wrong.push([n, near]);
    }
    check(`ข้อ 49 ต้นฉบับ ${rate} เฟรม อีกไฟล์ได้ภาพเดียวกันทุกเฟรมที่ลอง`, !wrong.length, wrong);
  }
}
