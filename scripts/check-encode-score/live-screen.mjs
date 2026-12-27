// ตั้งคะแนนบนจอของโปรแกรมจริง ลากไฟล์เข้าคิว เปลี่ยนวิธี ลองหา อ่านกล่องผล กดใช้ แล้วดูงานในคิว (แผน encode ชั้น 4.3)
// ข้อเล็กข้อน้อยของหน้าจออยู่ check-encode-score.mjs ที่นี่ดูว่าหน้าจอกับ Rust จริงต่อกันติด
import { AIM } from "./names.mjs";
import { resultWrong } from "./right.mjs";

const plain = (text) =>
  text
    .replace(/[\u200b\u2060\u00ad]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export async function screen({ c, t, check, film, TEMP, SHOTS, patient, listen }) {
  console.log("\n── บนจอ");
  // ไฟล์ใหม่ใช้ค่าที่เรื่องส่วนใหญ่ในคิวใช้ เรื่องที่ตั้ง 100 ไว้จากข้อก่อนต้องไม่อยู่ในคิว
  const old = (await t.ours(TEMP)).map((i) => i.id);
  if (old.length) await t.invoke("venc_queue_remove", { ids: old });
  // ทำเครื่องหมายหน้าเก่าไว้ ไม่งั้นเห็นเมนูของหน้าเก่าแล้วกดก่อนหน้าใหม่ขึ้น
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  const fresh = `!window.__old && !!document.querySelector("[data-navlist] .nav")`;
  await t.until(() => c.evaluate(fresh).catch(() => false), 15_000);
  // ตัวฟังหายไปกับหน้าเก่า ไม่มีแล้วตัวรอนึกว่างานค้าง
  await listen();
  await t.page("encode");
  const had = new Set((await t.ours(TEMP)).map((i) => i.id));
  await t.bring([film], film);
  const mine = async () => (await t.ours(TEMP)).find((i) => !had.has(i.id)),
    rate = async () => (await mine()).job.spec.video.rate;
  await t.until(async () => !!(await mine())?.source, 20_000);
  await t.only([(await mine()).id]);
  if (!check("หัวข้อคุณภาพมีปุ่มตั้งคะแนน", await t.until(() => t.has(AIM.by("score")), 5000))) return;
  await c.click(AIM.by("score"));
  check(
    "กดแล้วงานในคิวจริงเปลี่ยนเป็นตั้งคะแนน 85",
    await t.until(async () => (await rate()).score?.value === 85, 5000),
    await rate(),
  );
  await t.until(() => t.has(`${AIM.go}:not([aria-disabled="true"])`), 5000);
  await c.click(AIM.go);
  check("ระหว่างหา รอบแรกขึ้นบนจอก่อนจบ", await t.until(() => t.has(AIM.round(1)), 180_000, 100));
  await c.shot(`${SHOTS}/กำลังหา.png`);
  const ended = async () => {
    while (!(await t.has(["done", "cannot", "fail"].map(AIM.state).join(", "))))
      await new Promise((r) => setTimeout(r, 250));
  };
  await patient("หาบนจอ", ended());
  await t.until(async () => !!(await mine()).found, 5000);
  const { found } = await mine(),
    read = async (css) => plain(await t.text(css)),
    told = await c.evaluate(
      `[...document.querySelectorAll('${AIM.size}, ${AIM.size} *')].map((e) => e.title || e.dataset.htitle || "").join(" ")`,
    ),
    size = await read(AIM.size),
    seen = {
      crf: await read(AIM.foundCrf),
      got: await read(AIM.got),
      size,
      sizeTold: `${size} ${told}`,
      time: await read(AIM.time),
    },
    wrong = found?.crf == null ? ["เรื่องในคิวไม่มีผลการหา"] : resultWrong(seen, found);
  check("กล่องผลบนจอตรงกับที่ Rust หาได้", !wrong.length, wrong);
  await c.shot(`${SHOTS}/หาจบ.png`);
  if (wrong.length) return;
  await c.click(AIM.use);
  const used = async () => {
    const { mode, crf } = await rate();
    return mode === "crf" && crf === found.crf;
  };
  check("กดใช้แล้วงานในคิวจริงเป็น crf ที่หาได้", await t.until(used, 5000), await rate());
  await c.shot(`${SHOTS}/ใช้ crf ที่ได้.png`);
}
