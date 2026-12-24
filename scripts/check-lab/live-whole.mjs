// วัดคะแนนทั้งไฟล์ในโปรแกรมจริง ต้นฉบับกับตัวเอง สองค่าที่ห่างกัน ไฟล์ที่หัวเรื่องสั้นไป และที่จดลงชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2)
// SSIMULACRA2 ได้ราวห้าเฟรมของ 1080p ต่อวินาที ใช้กับคลิปสี่วินาทีครั้งเดียว ที่เหลือวัดด้วยแบบที่เร็ว โค้ดที่จับคู่เฟรมกับทำกราฟเป็นชุดเดียวกันทุกแบบ
import { join } from "node:path";
import { FPS, ffmpeg, lengthOf, meanOf, vmafOf } from "./live-media.mjs";

export async function wholeScore(w) {
  const { check, film, media, invoke, TEMP } = w,
    made = await w.wholes(),
    [good, bad] = [made[0].result.path, made.at(-1).result.path],
    long = lengthOf(film);
  let serial = 0;
  const score = (b, kind, more = {}) =>
    w.patient(`วัด ${kind}`, invoke("cmp_score", { a: film, b, kind, id: `คะแนน-${process.pid}-${++serial}`, ...more }));

  const short = join(TEMP, "สี่วินาทีแรก.mkv");
  await ffmpeg([["-i", film, "-map", "0:V:0", "-c", "copy", "-t", 4], [short]]);
  const same = await score(short, "ssimulacra2", { a: short, offset: 0 });
  check("ต้นฉบับเทียบกับตัวเองได้ 100 ทุกเฟรม", same.mean > 99.9 && same.min > 99.9, [same.mean, same.min]);

  const [high, low] = [await score(good, "xpsnr"), await score(bad, "xpsnr")];
  check("ไฟล์ที่ crf ต่ำกว่าได้คะแนนสูงกว่า", high.mean > low.mean, [high.mean, low.mean]);
  const { points, worst, min, frames } = low;
  check(
    "กราฟไม่เกินสองพันจุด เรียงตามเวลา คลุมทั้งเรื่อง",
    points.length > 10 &&
      points.length <= 2000 &&
      points.every(([at], i) => at >= 0 && at < long && (!i || at > points[i - 1][0])) &&
      points[0][0] < long * 0.05 &&
      points.at(-1)[0] > long * 0.9,
    { จุด: points.length, เริ่ม: points[0], จบ: points.at(-1), วัดกี่เฟรม: frames },
  );
  check(
    "จุดแย่สุดขึ้นก่อน ไม่เกินห้าจุด ห่างกันไม่ต่ำกว่าหนึ่งวินาที และอยู่บนกราฟ",
    worst[0].value === min &&
      worst.length <= 5 &&
      worst.every(
        (x, i) => (!i || x.value >= worst[i - 1].value) && worst.every((y) => x === y || Math.abs(x.at - y.at) >= 0.99),
      ) &&
      Math.abs(Math.min(...points.map((p) => p[1])) - min) < 0.01,
    worst,
  );

  const vmaf = await score(bad, "vmaf"),
    mine = await vmafOf(film, bad, { seconds: long, temp: TEMP });
  check("VMAF ทั้งไฟล์ตรงกับที่ ffmpeg วัดเอง", Math.abs(vmaf.mean - meanOf(mine)) < 1, [vmaf.mean, meanOf(mine)]);
  // vmafOf ไม่นับเฟรมแรก
  const real = mine[Math.round(vmaf.worst[0].at * FPS) - 1];
  check("เวลาของจุดแย่สุดตรงกับเฟรมนั้นจริง", Math.abs(real - vmaf.worst[0].value) < 1.5, {
    เวลา: vmaf.worst[0],
    วัดเองที่เฟรมนั้น: real,
  });

  const { path, offset } = media.head,
    right = await score(path, "xpsnr", { offset }),
    wrong = await score(path, "xpsnr", { offset: 0 });
  check("หัวเรื่องสั้นไป ส่งระยะแล้ววัดเฟรมเดียวกัน", right.mean - wrong.mean > 10, { ส่งระยะ: right.mean, ไม่ส่ง: wrong.mean });

  // จดเองเมื่อวัดคู่ต้นฉบับกับไฟล์ที่แปลงของมัน · ต้นทางในคิวเป็นชื่อใหม่ของหนังเรื่องเดียวกัน
  const item = (await invoke("venc_shelf", { adult: false })).items.find((x) => x.path === good);
  check("ไฟล์ที่แปลงขึ้นชั้นไฟล์ที่แปลงแล้ว", !!item, good);
  if (!item) return;
  const kept = await score(good, "vmaf", { a: item.src }),
    saved = (await invoke("venc_shelf_more", { id: item.id })).score;
  check(
    "จดคะแนนลงชั้นไฟล์ที่แปลงเอง พร้อมชื่อแบบวัด",
    saved?.kind === "vmaf" && Math.abs(saved.value - kept.mean) < 0.001,
    saved,
  );
}
