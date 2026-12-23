// ฉากภาพก่อนกับหลัง เส้นแบ่ง คำตอบที่มาช้า ผิดพลาด เส้นเวลา และซับ (BUGS ข้อ 1074 · รายงานข้อ 18.6.3 18.6.6)
// ภาพหลังต้องมาจาก venc_preview เท่านั้น ดูจากที่อยู่ของภาพบนจอเทียบกับคำตอบของ Rust จำลอง และจากสีจริงบนจอ
import { WIN } from "./kit.mjs";
import { PIC } from "./names.mjs";

/** สีของจุดหนึ่งบนจอ อ่านจากภาพหน้าจอ */
async function colorAt(t, x, y) {
  const png = await t.page.screenshot({
    clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 },
    scale: "css",
  });
  return t.enc(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()),
      x = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    x.drawImage(bitmap, 0, 0);
    return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3);
  }, png.toString("base64"));
}
const gray = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) < 8;
const pic = (t, css) => t.enc((css) => window.__pic.picture(css), css);
const src = (t, css) => t.page.getAttribute(css, "src");
const answer = (t, back = 1) => t.enc((back) => window.__enc.shots.at(-back), back);

async function sides(t) {
  await t.open(0);
  await t.part("ภาพก่อนกับหลัง", async () => {
    const { answer: a } = await answer(t);
    t.check(
      "ภาพก่อนกับหลังเป็นไฟล์ที่ Rust ทำให้",
      (await src(t, PIC.before)).startsWith(a.before) && (await src(t, PIC.after)).startsWith(a.after),
    );
    const [before, after] = [await pic(t, PIC.before), await pic(t, PIC.after)];
    t.check(
      "สองภาพซ้อนกันพอดี จุดเดียวกันอยู่ที่เดียวกัน",
      ["left", "top", "width", "height"].every((k) => Math.abs(before[k] - after[k]) < 1),
      { ก่อน: before, หลัง: after },
    );
    t.same("ภาพมุมเหลี่ยมทั้งสองภาพ", [before.radius, after.radius], ["0px", "0px"]);
  });
  await t.part("เส้นแบ่ง", async () => {
    await t.stay(0);
    await t.put("color.gray", true);
    await t.drawn();
    const p = await pic(t, PIC.after),
      at = (part) => colorAt(t, p.left + p.width * part, p.top + p.height * 0.12),
      line = await t.page.locator(PIC.split).boundingBox(),
      mid = (line.x + line.width / 2 - p.left) / p.width;
    t.check("เปิดมาเส้นแบ่งอยู่กลางภาพ", Math.abs(mid - 0.5) < 0.03, mid);
    t.same("ซ้ายของเส้นเป็นภาพก่อน ขวาเป็นภาพหลัง", [gray(await at(0.3)), gray(await at(0.7))], [false, true]);
    await t.shot("ก่อนกับหลัง-ขาวดำ", WIN);
    for (const to of [0.9, 0.1]) {
      const now = await t.page.locator(PIC.split).boundingBox(),
        y = p.top + p.height * 0.3;
      await t.page.mouse.move(now.x + now.width / 2, y);
      await t.page.mouse.down();
      await t.page.mouse.move(p.left + p.width * to, y, { steps: 8 });
      await t.page.mouse.up();
      const said = [gray(await at(0.3)), gray(await at(0.7))],
        want = to > 0.5 ? [false, false] : [true, true];
      t.same(`ลากเส้นแบ่งไป ${to * 100}% ภาพเปลี่ยนตาม`, said, want);
    }
    t.same("ไม่ได้เลียนแบบสีด้วยสไตล์ของหน้าเว็บ", (await pic(t, PIC.after)).filter, "none");
  });
  await t.part("ซูม", async () => {
    await t.stay(0);
    await t.tab("crop");
    await t.put("crop.left", 40);
    const zoom = (how) => t.tap(PIC.zoom(how)),
      far = () => t.enc(([line, img]) => window.__pic.lineOff(line, img, "left", 40), [PIC.line("left"), PIC.before]);
    const fit = await pic(t, PIC.before);
    await zoom("in");
    const near = await pic(t, PIC.before);
    t.check("ซูมเข้าแล้วภาพใหญ่ขึ้น", near.sx > fit.sx * 1.05, [fit.sx, near.sx]);
    t.check("ซูมแล้วเส้นขอบยังตรงจุดภาพ", Math.abs(await far()) <= 1, await far());
    await zoom("real");
    t.check(
      "หนึ่งจุดต่อหนึ่งจุด ภาพไม่ถูกย่อขยาย",
      Math.abs((await pic(t, PIC.before)).sx * t.dpr - 1) < 0.01,
      (await pic(t, PIC.before)).sx,
    );
    await t.shot("ซูม-หนึ่งต่อหนึ่ง", WIN);
    await zoom("out");
    await zoom("fit");
    t.check(
      "กดพอดีจอแล้วกลับเท่าเดิม",
      Math.abs((await pic(t, PIC.before)).sx - fit.sx) < 0.002,
      (await pic(t, PIC.before)).sx,
    );
  });
  await t.part("เทียบเต็มจอ", async () => {
    await t.stay(0);
    await t.tap(PIC.full);
    await t.page.waitForSelector("[data-icmp]");
    const { answer: a } = await answer(t),
      shown = await t.enc(() => [...document.querySelectorAll("[data-icmp] img")].map((i) => i.getAttribute("src")));
    t.check(
      "เทียบเต็มจอใช้ภาพคู่เดียวกัน",
      [a.before, a.after].every((u) => shown.some((s) => s.startsWith(u))),
      shown,
    );
    await t.page.keyboard.press("Escape");
    t.check(
      "Esc ปิดเฉพาะตัวเทียบ หน้าต่างปรับภาพยังอยู่",
      (await t.until(() => !document.querySelector("[data-icmp]"))) && (await t.count(WIN)) === 1,
    );
  });
}

async function waits(t) {
  await t.open(0);
  await t.part("ระหว่างรอภาพ", async () => {
    const was = await src(t, PIC.after);
    await t.enc((css) => {
      window.__enc.previewMs = 900;
      window.__blank = window.__pic.watchBlank(css);
    }, PIC.after);
    await t.type("deband", 3).catch(async () => t.put("deband", 3));
    t.check(
      "กำลังทำภาพ บอกบนจอ",
      await t.until((css) => [...document.querySelectorAll(css)].some(window.__see.seen), PIC.busy, 3000),
    );
    t.same("ระหว่างรอ ภาพเดิมยังอยู่", await src(t, PIC.after), was);
    await t.shot("กำลังทำภาพ", WIN);
    await t.drawn();
    t.check(
      "ได้ภาพใหม่แล้วป้ายกำลังทำหาย",
      await t.until((css) => ![...document.querySelectorAll(css)].some(window.__see.seen), PIC.busy),
    );
    t.check("เปลี่ยนเป็นภาพใหม่", (await src(t, PIC.after)) !== was);
    t.same("ไม่มีเฟรมไหนที่ภาพว่าง", await t.enc(() => window.__blank()), []);
  });
  await t.part("คำตอบเก่ามาทีหลัง", async () => {
    await t.stay(0);
    await t.enc(() => Object.assign(window.__enc, { previewMs: 30, previewLate: true, previewWaits: [3000, 60] }));
    const from = await t.shotsSoFar();
    await t.locate("rotate");
    await (await t.choices("rotate"))[1].go();
    await t.until((n) => window.__enc.shots.length > n, from);
    await (await t.choices("rotate"))[2].go();
    await t.until(
      (n) => window.__enc.shots.length >= n + 2 && window.__enc.shots.slice(n).every((s) => s.state === "ok"),
      from,
    );
    const [old, fresh] = await t.enc(
      (n) => window.__enc.shots.slice(n).map(({ state, done }) => ({ state, done })),
      from,
    );
    t.check("ลองได้จริง คำตอบเก่ามาถึงหลังคำตอบใหม่", old?.state === "ok" && fresh?.state === "ok" && old.done > fresh.done, {
      เก่า: old,
      ใหม่: fresh,
    });
    await t.enc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
    const last = (await answer(t)).answer.after;
    t.check("ภาพบนจอเป็นของคำขอล่าสุด", (await src(t, PIC.after)).startsWith(last), {
      บนจอ: (await src(t, PIC.after)).slice(0, 40),
      ล่าสุด: last.slice(0, 40),
    });
    await t.enc(() => (window.__enc.previewLate = false));
  });
  await t.part("ตัวเก่าโดนยกเลิก", async () => {
    await t.stay(0);
    await t.locate("rotate");
    await t.enc(() => (window.__enc.previewWaits = [60_000, 40]));
    const from = await t.shotsSoFar();
    await (await t.choices("rotate"))[3].go();
    await t.until((n) => window.__enc.shots.length > n, from);
    await (await t.choices("rotate"))[0].go();
    await t.until((n) => window.__enc.shots.length > n + 1 && window.__enc.shots.at(-1).state === "ok", from);
    t.check(
      "ตัวเก่าที่ยกเลิกไม่ขึ้นเป็นข้อผิดพลาด",
      (await t.enc((n) => window.__enc.shots[n].state, from)) === "cancelled" && !(await t.count(PIC.error)),
    );
  });
  await t.part("ทำภาพไม่สำเร็จ", async () => {
    await t.stay(0);
    await t.locate("rotate");
    await t.drawn();
    const was = await src(t, PIC.after);
    await t.enc(() => (window.__enc.previewFail = "ffmpeg ตอบว่าไฟล์อ่านต่อไม่ได้"));
    await (await t.choices("rotate"))[2].go();
    t.check("บอกเหตุผลบนภาพ", await t.reads(PIC.error, /อ่านต่อไม่ได้/), await t.text(PIC.error).catch(() => "ไม่ขึ้น"));
    t.same("ภาพเดิมยังอยู่ใต้ข้อความ", await src(t, PIC.after), was);
    await t.shot("ทำภาพไม่สำเร็จ", WIN);
    await t.layout("ทำภาพไม่สำเร็จ", WIN);
    await t.enc(() => (window.__enc.previewFail = null));
    await (await t.choices("rotate"))[0].go();
    t.check(
      "ทำสำเร็จแล้วข้อความหาย",
      (await t.drawn()) && (await t.until((css) => !document.querySelector(css), PIC.error)),
    );
  });
  await t.part("เปลี่ยนรัว ๆ", async () => {
    await t.stay(0);
    await t.locate("color.brightness");
    const bar = t.page.locator(`${PIC.field("color.brightness")} [role=slider]`).first(),
      from = await t.shotsSoFar(),
      box = await bar.boundingBox();
    await t.page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    await t.page.mouse.down();
    await t.page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2, { steps: 25 });
    await t.page.mouse.up();
    await t.until(() => window.__enc.shots.at(-1).job.spec.picture.filters.color.brightness > 40);
    const times = (await t.shotsSoFar()) - from;
    t.check("ลากแถบหนึ่งครั้งขอภาพไม่เกินสี่ครั้ง", times >= 1 && times <= 4, times);
  });
}

async function timeline(t) {
  const at = async () => (await answer(t)).at;
  const moved = async (was) => {
    await t.until((was) => Math.abs(window.__enc.shots.at(-1).at - was) > 1e-4, was);
    await t.drawn();
    return at();
  };
  await t.open(0);
  await t.part("เส้นเวลา", async () => {
    const bar = t.page.locator(`${PIC.time}[role=slider], ${PIC.time} [role=slider]`).first(),
      box = await bar.boundingBox();
    let was = await at();
    await t.page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
    const there = await moved(was);
    t.check("กดเส้นเวลาที่สามในสี่ ภาพไปที่ราว 45 วินาที", Math.abs(there - 45) < 2.5, there);
    t.check(
      "บอกเลขเฟรมของต้นฉบับ",
      (await t.text(PIC.frame)).replaceAll(",", "").includes(String(Math.round(there * 24))),
      await t.text(PIC.frame),
    );
    for (const [step, sign] of [
      ["1", 1],
      ["-1", -1],
    ]) {
      was = await at();
      await t.tap(PIC.step(step));
      const d = (await moved(was)) - was;
      t.check(`ปุ่มทีละเฟรม ${sign > 0 ? "ไป" : "กลับ"} ขยับหนึ่งเฟรมพอดี`, Math.abs(d * 24 - sign) < 0.01, d * 24);
    }
    was = await at();
    await bar.focus();
    await t.page.keyboard.press("ArrowRight");
    t.check("ลูกศรบนเส้นเวลาไปข้างหน้า", (await moved(was)) > was, [was, await at()]);
    const seen = [];
    for (const to of ["dark", "bright", "next"]) {
      was = await at();
      await t.tap(PIC.jump(to));
      seen.push(+(await moved(was)).toFixed(2));
    }
    t.check("ปุ่มไปฉากมืด สว่าง ถัดไป พาไปคนละที่", new Set(seen).size === 3, seen);
  });
}

async function subs(t) {
  const burn = async () => (await t.lastJob()).burn;
  await t.open(0);
  await t.part("ฝังซับ", async () => {
    t.same("เปิดมาไม่ฝังซับ", await burn(), null);
    await t.locate("burn");
    const list = await t.choices("burn"),
      got = [];
    for (const c of list) {
      await t.enc(() => (window.__pickNext = "D:\\ซับ\\ฉบับพี่กัน 'ใหม่' (2024), แก้แล้ว.ass"));
      got.push(await t.press("burn", c));
    }
    const has = (want) => got.some((b) => JSON.stringify(b) === JSON.stringify(want));
    t.check("เลือกแทร็กซับในหนังได้ครบทุกแทร็ก", has({ kind: "track", stream: 3 }) && has({ kind: "track", stream: 4 }), got);
    t.check(
      "เลือกไฟล์ซับข้างนอกได้ ชื่อมีเครื่องหมายก็ถึง Rust ครบ",
      has({ kind: "file", path: "D:\\ซับ\\ฉบับพี่กัน 'ใหม่' (2024), แก้แล้ว.ass" }),
      got,
    );
    const track = list[got.findIndex((b) => b?.stream === 3)];
    if (JSON.stringify(await burn()) !== JSON.stringify({ kind: "track", stream: 3 })) await track.go();
    await t.landed("burn", { kind: "track", stream: 3 });
    t.check("เตือนว่าฝังแล้วเอาออกไม่ได้", await t.reads(WIN, /เอาออกไม่ได้/));
    await t.drawn();
    await t.shot("ฝังซับ-มีซับ", WIN);
  });
  await t.part("สลับมีซับกับไม่มีซับ", async () => {
    const on = await src(t, PIC.after);
    await t.tap(PIC.subs);
    t.same("กดสลับแล้วขอภาพแบบไม่มีซับ", await t.landed("burn", null), null);
    await t.drawn();
    t.check("ภาพบนจอเปลี่ยน", (await src(t, PIC.after)) !== on);
    await t.shot("ฝังซับ-ไม่มีซับ", WIN);
    await t.tap(PIC.subs);
    t.same("กดอีกครั้งซับกลับมา", await t.landed("burn", { kind: "track", stream: 3 }), { kind: "track", stream: 3 });
    // ดูแบบไม่มีซับอยู่แล้วกดใช้ ซับที่เลือกไว้ต้องไม่หาย ปุ่มสลับมีไว้ดูเท่านั้น
    await t.tap(PIC.subs);
    await t.landed("burn", null);
    const at = await t.apply(),
      { args } = await t.sent("venc_queue_set", at);
    t.same("กดใช้ตอนดูแบบไม่มีซับ ซับที่เลือกไว้ยังไปที่คิว", args.burn, { kind: "track", stream: 3 });
  });
}

const main = [{ file: "main" }];
const withDpr = (run, dpr = 1) => ({ dpr, run: (t) => run({ ...t, dpr }) });
export const imageScenes = [
  { name: "ภาพก่อนกับหลัง", ...withDpr(sides, 1.25), sim: { seed: main } },
  { name: "ภาพมาช้าและผิดพลาด", run: waits, sim: { seed: main } },
  { name: "เส้นเวลา", run: timeline, sim: { seed: main } },
  { name: "ซับ", run: subs, sim: { seed: main } },
];
