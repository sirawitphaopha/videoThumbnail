// ตัด รวม และเล่นต่อกันจากหน้าจอของโปรแกรมจริง เลขบนจอก่อนกดเทียบกับไฟล์ที่ได้ ภาพที่ตัวเล่นวาดตรงรอยต่อต้องไม่ดำ (แผน encode ชั้น 2.5)
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { sleep } from "../check-encode-live/guard.mjs";
import { readFrames } from "../lib/frame-code.mjs";
import { JOIN_MEDIA } from "../make-test-media/join-files.mjs";
import { CUT, JOIN, SC } from "./kit.mjs";
import { copyOf, judge } from "./live-truth.mjs";

/** หน้าต่างอย่างที่ Windows วาด รวมภาพหนังของ mpv ที่ภาพถ่ายผ่าน CDP เห็นเป็นสีดำ */
const windowShot = (file) =>
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/winshot.ps1", "-Out", file],
    { windowsHide: true },
  );

const FRAMES = /([\d,]+)\s*เฟรม/;
const frames = (text) => Number(FRAMES.exec(text.replace(/[\u00a0\u200b\u2060]/g, " "))?.[1].replaceAll(",", ""));

export async function screenCases({ c, t, invoke, check, until, films, watch, all, SHOTS, TEMP }) {
  const media = JOIN_MEDIA.long,
    mine = async (name) => (await all()).find((s) => s.name === name && s.file.path === films.long),
    [middle, exact, first] = await Promise.all(["กลางกลุ่ม", "ตรงคีย์เฟรม", "ต้นเรื่อง"].map(mine)),
    row = (s) => `[data-sp-row="${s.id}"]`,
    shows = (css, ms = 15_000) => until(() => t.has(css), ms, 60),
    press = async (css) => {
      if (!(await shows(css))) throw new Error(`ไม่เห็น ${css} บนจอ`);
      await c.click(css);
    },
    truth = (s) => copyOf(media, films.long, s.frames);

  await watch(films.long);
  await t.page("scene");
  await press(`${row(middle)} .sp-pick`);
  await press("[data-sp-cut]");
  await press(`${CUT} ${SC.how("copy")}`);
  await until(async () => frames(await t.text(`${CUT} ${SC.frames}`)) > 0, 15_000, 60);
  const told = frames(await t.text(`${CUT} ${SC.frames}`)),
    early = await t.text(`${CUT} ${SC.early}`);
  await c.shot(join(SHOTS, "ตัดจากหน้าจอ.png"));
  check("หน้าต่างตัด บอกว่าเริ่มเร็วขึ้น 2.5 วินาที", /2\.50?\D/.test(`${early} `), early);
  await press(`${CUT} ${SC.go}`);
  check("หน้าต่างตัด เสร็จแล้วบอก", await shows(`${CUT} ${SC.saved}`, 60_000));
  await c.shot(join(SHOTS, "ตัดเสร็จ.png"));
  const file = (await mine("กลางกลุ่ม")).files.at(-1),
    cut = judge(file.path, [truth(middle)], { tracks: 2 });
  check("เฟรมที่บอกบนจอเท่ากับที่นับได้ในไฟล์", told === cut.times.length && !cut.picture.length, [
    told,
    cut.times.length,
    cut.picture,
  ]);
  await c.key("Escape");

  for (const s of [exact, middle, first]) await press(`${row(s)} [data-sp-check]`);
  await press("[data-sp-join]");
  await until(async () => frames(await t.text(`${JOIN} ${SC.frames}`)) > 0, 15_000, 60);
  const sum = frames(await t.text(`${JOIN} ${SC.frames}`));
  const still = join(TEMP, "แผงรวม.png");
  await invoke("mpv_dev_shot", { path: still });
  const shown = (await until(async () => existsSync(still), 1500, 15)) ? readFrames(still)[0] : null;
  check("เปิดแผงรวมแล้ว หนังยังขึ้นภาพในฉากที่เลือก", shown >= middle.frames[0] && shown <= middle.frames[1], shown);
  windowShot(join(SHOTS, "รวมจากหน้าจอ.png"));
  const shelf = async () => (await invoke("venc_shelf", { adult: false })).items.map((x) => x.path),
    had = await shelf();
  await press(`${JOIN} ${SC.go}`);
  check("แผงรวม เสร็จแล้วบอก", await shows(`${JOIN} ${SC.saved}`, 60_000));
  await c.shot(join(SHOTS, "รวมเสร็จ.png"));
  const whole = (await shelf()).find((x) => !had.includes(x)),
    joined = judge(whole, [exact, middle, first].map(truth), { tracks: 2 });
  check("รวมจากหน้าจอ เฟรมที่บอกเท่ากับในไฟล์ ลำดับตามที่ติ๊ก", sum === joined.times.length && !joined.picture.length, [
    sum,
    joined.picture,
  ]);
  check("รวมจากหน้าจอ เสียงกับภาพตรงกันหลังรอยต่อ", !joined.sound.length && !joined.pace.length, [
    joined.sound.slice(0, 3),
    joined.pace,
  ]);

  // ---------- เล่นต่อกันแบบเสมือน
  await c.key("Escape");
  const ids = [exact, first, middle].map((s) => s.id),
    joins = ids.slice(1).map(() => ({ fade: 0, curve: "tri" })),
    list = await invoke("scene_list_save", { list: { id: "", name: "ไฟล์เทสเล่นต่อกัน", made: 0, scenes: ids, joins } });
  check(
    "รายการที่บันทึกอยู่ในโปรแกรม",
    (await invoke("scene_lists")).some((l) => l.id === list.id && l.scenes.join() === ids.join()),
  );
  await press(`${SC.list(list.id)} button, button${SC.list(list.id)}`);
  await press(`${JOIN} ${SC.play}`);
  /** ภาพที่ตัวเล่นวาดอยู่ ถ่ายติดกันจนเล่นจบ · ฉากละสองถึงห้าวินาที */
  const seen = [];
  for (let i = 0, end = Date.now() + 30_000; Date.now() < end; i++) {
    const shot = join(TEMP, `เล่น-${i}.png`),
      on = await c.evaluate(
        `document.querySelector('[data-sc-join-row][aria-current="true"]')?.dataset.scJoinRow ?? null`,
      );
    if (!on && seen.some((x) => x.on)) break;
    await invoke("mpv_dev_shot", { path: shot });
    if (await until(async () => existsSync(shot), 1500, 15)) seen.push({ on, shot });
    await sleep(20);
  }
  // อ่านเลขเฟรมหลังเล่นจบ อ่านทีละใบระหว่างเล่นแล้วฉากสั้นถ่ายได้ภาพเดียว (BUGS ข้อ 1498)
  for (const x of seen) x.number = readFrames(x.shot)[0] ?? null;
  const playing = seen.filter((x) => x.on),
    order = playing.map((x) => x.on).filter((id, i, l) => id !== l[i - 1]);
  check("เล่นครบสามฉากตามลำดับ", order.join() === ids.join(), order);
  // เครื่องแน่นแล้วถ่ายได้น้อย ฉากละสองภาพก็พอบอกว่าภาพขึ้นจริง
  const counts = ids.map((id) => playing.filter((x) => x.on === id).length);
  check("ถ่ายได้ฉากละสองภาพขึ้นไป", Math.min(...counts) >= 2, counts);
  const blank = playing.flatMap((x, i) => (x.number === null ? [`${i} จาก ${playing.length}`] : []));
  check("ไม่มีภาพดำหรือภาพขาดตลอดการเล่น", !blank.length, blank);
  const spans = [exact, first, middle].map((s) => s.frames),
    stray = playing.filter((x) => x.number !== null && !spans.some(([a, b]) => x.number >= a && x.number <= b + 1));
  check("ภาพที่เล่นอยู่ในฉากทุกภาพ", !stray.length, stray.slice(0, 6));
  await invoke("scene_list_remove", { id: list.id });
}
