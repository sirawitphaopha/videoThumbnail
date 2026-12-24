// ฉากตั้งค่าฝั่งขวา กล่องไฟล์ คุณภาพ คาดขนาด ข้อที่ขัดกัน (BUGS ข้อ 1069 · รายงานข้อ 18.2.2 18.5.5)
import { MENU } from "./kit.mjs";
import { PRESETS, TABLE } from "./sim.mjs";

const spec0 = (t) => t.enc(() => window.__enc.queue.items[0].job.spec);
/** รอจน Rust ได้ค่าที่แก้บนจอ */
const settled = (t, fn, arg) => t.until(fn, arg);

async function quality(t) {
  await t.part("แถบ crf", async () => {
    const slider = t.page.locator("[data-enc-crf] [role=slider]"),
      range = await slider.evaluate((e) => [e.ariaValueMin, e.ariaValueMax].map(Number));
    const { crf } = TABLE.codecs.find((c) => c.id === "x265");
    t.same("ปลายแถบตรงกับช่วงของ x265", range, [crf.min, crf.max]);
    t.check(
      "บอกสองปลายว่าทางไหนชัดขึ้นทางไหนเล็กลง",
      /ชัด/.test(await t.text("[data-enc-endl]")) && /เล็ก/.test(await t.text("[data-enc-endr]")),
    );
    const was = (await spec0(t)).video.rate.crf;
    await slider.focus();
    await t.page.keyboard.press("ArrowRight");
    t.check(
      "กดลูกศรขวา ค่าเพิ่มและถึงคิว",
      await settled(t, (was) => window.__enc.queue.items[0].job.spec.video.rate.crf > was, was),
    );
    t.check("แก้จากชุดแล้วขึ้นป้ายบอก", await t.reads("[data-enc-preset]", /แก้จาก/));
    const box = await slider.boundingBox(),
      sent = await t.mark();
    await t.page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
    await t.page.mouse.down();
    await t.page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 12 });
    await t.page.mouse.up();
    t.check("ลากแถบแล้วค่าตามมือ", await settled(t, () => window.__enc.queue.items[0].job.spec.video.rate.crf > 30));
    const times = (await t.calls("venc_queue_set", sent)).length;
    t.check("ลากหนึ่งครั้งส่งไม่เกินสามครั้ง ไม่เขียนไฟล์คิวทุกจุดภาพ", times >= 1 && times <= 3, times);
    const type = async (v) => {
      await t.page.locator("[data-enc-crf-in]").fill(v);
      await t.page.keyboard.press("Enter");
    };
    await type("18");
    t.check("พิมพ์ 18 แล้วถึงคิว", await settled(t, () => window.__enc.queue.items[0].job.spec.video.rate.crf === 18));
    await type("18.34");
    t.check(
      "พิมพ์ละเอียดเกินขั้นของ x265 ปัดเป็น 18.3",
      await settled(t, () => window.__enc.queue.items[0].job.spec.video.rate.crf === 18.3),
    );
    const at = await t.mark();
    await type("99");
    const { args } = await t.sent("venc_queue_set", at);
    t.same("พิมพ์เกินช่วง ค่าที่ถึงคิวหยุดที่ 51", args.spec.video.rate.crf, 51);
    await t.tap("[data-enc-reset]");
    t.check(
      "ปุ่มคืนค่าของชุด",
      await settled(
        t,
        (was) =>
          window.__enc.queue.items[0].job.spec.video.rate.crf === was &&
          window.__enc.queue.items[0].preset === "matroska-h265-hq",
        was,
      ),
    );
    t.check(
      "คืนแล้วป้ายแก้จากชุดหาย",
      await t.until(() => !/แก้จาก/.test(document.querySelector("[data-enc-preset]").innerText)),
    );
  });
}

async function boxes(t) {
  await t.part("กล่องไฟล์ทุกแบบ", async () => {
    const wrong = [],
      { containers } = TABLE.codecs.find((c) => c.id === "x265");
    for (const [at, box] of TABLE.containers.entries()) {
      await t.openMenu("[data-enc-container]");
      const option = t.page.locator(`${MENU} [role="option"]`).nth(at);
      if (!(await option.innerText()).includes(box.label)) wrong.push(`ลำดับที่ ${at + 1} ไม่ใช่ ${box.label}`);
      if (box.id !== "raw" && !containers.includes(box.id)) {
        const [off, why] = await option.evaluate((e) => [e.getAttribute("aria-disabled"), e.title]);
        if (off !== "true" || !why) wrong.push(`${box.label} ใส่ H.265 ไม่ได้ แต่ยังเลือกได้หรือไม่บอกเหตุผล`);
        await t.page.keyboard.press("Escape");
        continue;
      }
      await option.click();
      if (!(await settled(t, (id) => window.__enc.queue.items[0].job.spec.container === id, box.id)))
        wrong.push(`${box.label} ค่าไม่ถึงคิว`);
      const blocked = await t.enc(() => {
        const [{ job, source }] = window.__enc.queue.items;
        return window.__enc.problems(job, source).filter((p) => p.block).length;
      });
      const shown = await t.until(
        (n) =>
          document.querySelectorAll("[data-enc-problem][data-block]:not([data-block='false'])").length === n &&
          !!document.querySelector("[data-enc-start]").getAttribute("aria-disabled") === n > 0,
        blocked,
      );
      if (!shown) wrong.push(`${box.label} มีข้อห้าม ${blocked} ข้อ แต่บนจอหรือปุ่มเริ่มไม่ตรง`);
      if (blocked && !(await t.text("[data-enc-why-not]"))) wrong.push(`${box.label} ปุ่มเริ่มกดไม่ได้แต่ไม่บอกเหตุผล`);
    }
    t.check("กล่องไฟล์เก้าแบบ ค่าถึงคิว ข้อห้ามขึ้นครบ ปุ่มเริ่มตามข้อห้าม", !wrong.length, wrong);
    await t.choose("[data-enc-container]", "MKV");
  });
  await t.part("สวิตช์เก็บไม่เก็บ", async () => {
    for (const what of ["subs", "chapters", "fonts", "cover"]) {
      const was = (await spec0(t))[what],
        css = `[data-enc-keep="${what}"]`;
      await t.tap(css);
      t.check(
        `สวิตช์ ${what} กดแล้วค่ากลับด้าน`,
        await settled(t, ([k, was]) => window.__enc.queue.items[0].job.spec[k] === !was, [what, was]),
      );
      await t.tap(css);
      t.check(
        `สวิตช์ ${what} กดซ้ำแล้วกลับเดิม`,
        await settled(t, ([k, was]) => window.__enc.queue.items[0].job.spec[k] === was, [what, was]),
      );
    }
  });
  await t.part("สวิตช์ของที่ต้นฉบับไม่มี", async () => {
    await t.load([{ file: "vertical" }]);
    const shown = await t.enc(() =>
      Object.fromEntries(
        [...document.querySelectorAll("[data-enc-keep]")].map((e) => {
          const s = e.querySelector("[role=switch]");
          return [e.dataset.encKeep, [s.getAttribute("aria-checked"), s.disabled, e.closest("[title]")?.title ?? ""]];
        }),
      ),
    );
    t.same("ไม่มีซับ บท ฟอนต์ ปก สวิตช์ปิดและกดไม่ได้ทุกอัน บอกเหตุผล", shown, {
      subs: ["false", true, "ต้นฉบับไม่มีซับ"],
      chapters: ["false", true, "ต้นฉบับไม่มีบท"],
      fonts: ["false", true, "ต้นฉบับไม่มีฟอนต์"],
      cover: ["false", true, "ต้นฉบับไม่มีปก"],
    });
    const spec = await spec0(t);
    t.check(
      "ค่าของชุดยังอยู่ครบ ไม่ถูกปิดตามไฟล์",
      ["subs", "chapters", "fonts", "cover"].every((k) => spec[k] === true),
      spec,
    );
  });
  await t.part("บิตเรตกับขนาดไฟล์", async () => {
    const rate = (mode, o) => ({
      video: {
        ...PRESETS.find((p) => p.id === "general-h264-fast").spec.video,
        rate: { mode, crf: 20, kbps: 4000, passes: 2, sizeMb: 0, maxKbps: 0, bufKbps: 0, ...o },
      },
    });
    for (const [mode, box, key, value] of [
      ["bitrate", "[data-enc-kbps]", "kbps", 6500],
      ["size", "[data-enc-mb]", "sizeMb", 48],
    ]) {
      await t.load([{ file: "main", spec: rate(mode, { sizeMb: 25 }) }]);
      t.check(
        `โหมด ${mode} มีช่องตัวเลขแทนแถบ`,
        await t.until(([box]) => !!document.querySelector(box) && !document.querySelector("[data-enc-crf]"), [box]),
      );
      const input = t.page.locator(`input${box}, ${box} input`).first();
      await input.fill(String(value));
      await t.page.keyboard.press("Enter");
      t.check(
        `โหมด ${mode} พิมพ์ ${value} แล้วถึงคิว`,
        await settled(t, ([key, value]) => window.__enc.queue.items[0].job.spec.video.rate[key] === value, [
          key,
          value,
        ]),
      );
      await input.fill("");
      await t.page.keyboard.press("Enter");
      const left = (await spec0(t)).video.rate[key];
      t.check(
        `โหมด ${mode} ลบจนว่าง ไม่ได้ค่าที่ใช้ไม่ได้`,
        left === value ||
          (left === 0 && (await t.until(() => !!document.querySelector("[data-enc-problem][data-block]")))),
        left,
      );
    }
  });
}

/** เรื่องที่ตั้งเองไว้ไม่เปลี่ยนตามทั้งคิว จนกว่าจะสั่งรวม */
async function own(t) {
  const presets = () => window.__enc.queue.items.map((i) => i.preset).join();
  const all = async (name, want) =>
    t.check(name, await t.until((want) => window.__enc.queue.items.map((i) => i.preset).join() === want, want.join()), {
      ได้: await t.enc(presets),
      ต้องได้: want.join(),
    });
  await t.part("ตั้งเรื่องเดียวต่างจากทั้งคิว", async () => {
    await t.page.locator("[data-enc-row] [data-enc-title]").nth(1).click();
    await t.choose("[data-enc-preset]", "WebM VP9");
    await all("เลือกเรื่องเดียว เปลี่ยนชุดเฉพาะเรื่องนั้น", ["matroska-h265-hq", "web-webm-vp9", "matroska-h265-hq"]);
    await t.tap("[data-enc-target-all]");
    await t.choose("[data-enc-preset]", "H.264 Film");
    await all("เปลี่ยนทั้งคิว เรื่องที่ตั้งเองไว้ไม่เปลี่ยนตาม", ["matroska-h264-film", "web-webm-vp9", "matroska-h264-film"]);
    t.same("บอกว่ามีกี่เรื่องที่ตั้งเองไว้", await t.page.getAttribute("[data-enc-own]", "data-enc-own"), "1");
    await t.tap("[data-enc-pullown]");
    await all("กดใช้ค่านี้กับทุกเรื่อง เปลี่ยนครบ", Array(3).fill("matroska-h264-film"));
  });
}

async function estimate(t) {
  await t.part("ลองคาดขนาด", async () => {
    await t.enc(() => (window.__enc.estimateMs = 4000));
    await t.tap("[data-enc-est]");
    await t.tap("[data-enc-est-stop]");
    t.check(
      "หยุดลองคาดขนาดกลางทาง ส่งคำสั่งหยุด",
      await t.until(() => window.__enc.calls.some((c) => c.cmd === "venc_stop")),
    );
    t.check(
      "หยุดแล้วไม่ขึ้นเป็นข้อผิดพลาด",
      await t.until(
        () =>
          !!document.querySelector("[data-enc-est]") &&
          !/ไม่สำเร็จ/.test(document.querySelector("[data-encodepage]").innerText),
      ),
    );
    await t.enc(() => (window.__enc.estimateMs = 200));
    await t.tap("[data-enc-est]");
    t.check("ได้ผลแล้วขึ้นขนาดที่คาด", await t.reads("[data-enc-est-out]", /\d+(\.\d+)?\s*(MB|GB)/));
    const { estimate: e } = (await t.items())[0],
      shown = await t.text("[data-enc-est-out]");
    t.check(
      "ตัวเลขบนจอตรงกับผลจาก Rust",
      shown.includes((e.bytes / 1e6).toFixed(0)) || shown.includes((e.bytes / 1048576).toFixed(0)),
      { บนจอ: shown, ไบต์: e.bytes },
    );
    // ไฟล์ใหญ่ขึ้นไม่ใช่ข่าวดี ห้ามใช้สีเดียวกับเล็กลง · เทียบกับต้นฉบับขึ้นเฉพาะตอนเลือกเรื่องเดียว
    await t.tap("[data-enc-row]");
    const tone = async (times, says) => {
      await t.enc((times) => {
        const { queue } = window.__enc,
          item = queue.items[0];
        item.estimate = { ...item.estimate, bytes: item.source.size * times };
        window.__emit("venc-queue", structuredClone(queue));
      }, times);
      const read = await t.reads("[data-enc-est-out]", says);
      return read && t.enc(() => getComputedStyle(document.querySelector("[data-enc-est-out]")).color);
    };
    const [grown, shrunk] = [await tone(1.5, /ใหญ่ขึ้น 50%/), await tone(0.5, /เล็กลง 50%/)];
    t.check("ใหญ่ขึ้นกับเล็กลงคนละสี", grown && shrunk && grown !== shrunk, { grown, shrunk });
    t.check(
      "แถบล่างรวมขนาดที่คาดกับที่ว่าง",
      /\d+(\.\d+)?\s*(MB|GB)[\s\S]*\d+(\.\d+)?\s*(GB|TB)/.test(await t.text("[data-enc-total]")),
      await t.text("[data-enc-total]"),
    );
    await t.tap('[data-enc-keep="cover"]');
    t.check(
      "แก้ค่าแล้วขนาดที่คาดไว้หาย ไม่ค้างเลขเก่า",
      await t.until(
        () =>
          window.__enc.queue.items[0].estimate === null &&
          !/\d\s*(MB|GB)/.test(document.querySelector("[data-enc-est-out]")?.textContent ?? ""),
      ),
    );
  });
  await t.part("ข้อที่ควรรู้ก่อนเริ่ม", async () => {
    await t.load([{ file: "hdr10", preset: "general-h264-fast" }]);
    t.check("HDR กับ 8 บิต ห้ามเริ่มและบอกว่าสีจะซีด", await t.reads("[data-enc-problems]", /สีจะซีด/));
    t.check(
      "ปุ่มเริ่มกดไม่ได้และบอกเหตุผล",
      (await t.count("[data-enc-start][aria-disabled=true], [data-enc-start][disabled]")) === 1 &&
        (await t.text("[data-enc-why-not]")).length > 5,
    );
    const why = await t.enc(() => {
      const box = document.querySelector("[data-enc-why-not]"),
        link = box.querySelector("button"),
        tall = Math.round(box.getBoundingClientRect().height),
        foot = Math.round(document.querySelector(".enc-foot").getBoundingClientRect().height);
      return { tall, foot, full: link.title };
    });
    t.check("เหตุผลข้างปุ่มเริ่มไม่ชนขอบแถบ เหลือที่ว่างอย่างน้อย 8 px", why.foot - why.tall >= 8, why);
    t.check("ชี้แล้วเห็นเหตุเต็ม", /สีจะซีด/.test(why.full), why.full);
    t.check("ซับ ASS ใน MP4 บอกว่าสีกับตำแหน่งหาย", /ซับ ASS/.test(await t.text("[data-enc-problems]")));
    await t.shot("ข้อห้าม-HDR");
    await t.tap("[data-enc-tostop]");
    const inView = await t.enc(() => {
      const box = document.querySelector(".enc-setbody").getBoundingClientRect(),
        first = document.querySelector("[data-enc-problem]").getBoundingClientRect();
      return first.top >= box.top - 1 && first.bottom <= box.bottom + 1;
    });
    t.check("กดแถบแดงแล้วเลื่อนไปถึงข้อที่ต้องแก้", inView);
    await t.tap("[data-enc-why-not] button");
    t.same("กดเหตุผลข้างปุ่มเริ่ม แล้วเลือกเรื่องที่ต้องแก้ให้", await t.page.getAttribute("[data-enc-target]", "data-kind"), "one");
    const hdr = (v) => window.__enc.queue.items[0].job.spec.video.hdr === v,
      free = () => !document.querySelector("[data-enc-start]").hasAttribute("aria-disabled"),
      stuck = () => document.querySelector("[data-enc-start]").hasAttribute("aria-disabled");
    await t.segment("[data-enc-hdr]", "แปลงเป็นภาพธรรมดา");
    t.check("เลือกแปลงเป็นภาพธรรมดา ข้อห้ามหาย เริ่มได้", (await t.until(hdr, "sdr")) && (await t.until(free)));
    await t.segment("[data-enc-hdr]", "คงสี HDR");
    t.check("กลับไปคงสี HDR ข้อห้ามกลับมา", (await t.until(hdr, "keep")) && (await t.until(stuck)));
  });
}

export const setScenes = [
  { name: "คุณภาพ", run: quality, sim: { seed: [{ file: "main" }] } },
  { name: "กล่องไฟล์และของที่เก็บ", run: boxes, sim: { seed: [{ file: "main" }] } },
  { name: "ตั้งเองกับทั้งคิว", run: own, sim: { seed: ["main", "hdr10", "english"].map((file) => ({ file })) } },
  { name: "คาดขนาดและข้อห้าม", run: estimate, sim: { seed: [{ file: "main" }] } },
];
