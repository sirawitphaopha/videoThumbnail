// ฉากตัดขอบ ใช้ค่าที่หาให้ พิมพ์ ลากเส้น ลูกศร แว่นขยาย เลขคี่ ที่จอ 100% กับ 125% (BUGS ข้อ 1074 · รายงานข้อ 18.2.4)
// เลขที่ต้องได้เป็นจุดภาพของต้นฉบับ ไม่ใช่จุดของจอ เทียบกับตำแหน่งเส้นที่วัดจากกรอบภาพจริงบนจอ
import { readFileSync } from "node:fs";
import { PRESETS } from "../check-encode/sim.mjs";
import { WIN } from "./kit.mjs";
import { PIC, SIDES } from "./names.mjs";

const EDGES = { top: 138, bottom: 134, left: 6, right: 10 };
/** หน้าจอรอให้มือหยุดเท่านี้ก่อนขอภาพ */
const HOLD = Number(/HOLD_MS = (\d+)/.exec(readFileSync("src/pages/encode/picture/usePreview.ts", "utf8"))[1]);
/** ทิศที่ทำให้ตัดมากขึ้น */
const IN = { top: "ArrowDown", bottom: "ArrowUp", left: "ArrowRight", right: "ArrowLeft" };
const upright = (side) => side === "top" || side === "bottom";
const crop = async (t) => (await t.lastJob()).crop ?? { top: 0, bottom: 0, left: 0, right: 0 };
const off = (t, side, value) =>
  t.enc(
    ([line, img, side, value]) => window.__pic.lineOff(line, img, side, value),
    [PIC.line(side), PIC.before, side, value],
  );

/** เส้นทั้งสี่อยู่ตรงกับเลขในช่อง ไม่เกินหนึ่งจุดของจอ */
async function linesMatch(t, name, want) {
  const far = {};
  for (const side of Object.keys(SIDES)) {
    const d = await off(t, side, want[side]);
    if (d === null || Math.abs(d) > 1) far[SIDES[side]] = d;
  }
  t.check(`${name} เส้นทั้งสี่ด้านอยู่ตรงจุดภาพ`, !Object.keys(far).length, { ห่างกี่จุดของจอ: far });
}

async function useFound(t) {
  await t.tab("crop");
  await t.tap(PIC.use("crop"));
  await t.landed("crop.top", 138);
  t.same("กดใช้ค่าที่หาให้ ได้ บน 138 ล่าง 134 ซ้าย 6 ขวา 10", await crop(t), EDGES);
  for (const [side, n] of Object.entries(EDGES))
    t.same(`ช่องขอบ${SIDES[side]}ขึ้นเลข ${n}`, (await t.control(`crop.${side}`)).value, String(n));
  await t.drawn();
  await linesMatch(t, "ใช้ค่าที่หาให้", EDGES);
  // เนื้อภาพของตัวจำลองมีเส้นชมพูหนาหนึ่งจุดที่ขอบนอกสุด ตัดพอดีต้องเห็นครบทั้งสี่ด้าน
  const edge = await t.enc((css) => window.__pic.edges(css), PIC.after),
    pink = ([r, g, b]) => r > 200 && g < 110 && b > 90 && b < 200;
  t.check("ภาพหลังไม่เหลือขอบดำและไม่กินภาพ", Object.values(edge).every(pink), edge);
  const size = await t.enc((css) => window.__pic.picture(css), PIC.after);
  t.same("ภาพหลังขนาด 1904 × 808", [size.w, size.h], [1904, 808]);
  await t.tab("crop");
  await t.shot(`ตัดขอบ-ใช้ค่าที่หาให้-${t.dpr}`, WIN);
}

/** ลากเส้นหนึ่งด้านไปที่จุดภาพที่ต้องการ */
async function drag(t, side, to) {
  const now = (await crop(t))[side],
    p = await t.enc((css) => window.__pic.picture(css), PIC.before),
    r = await t.page.locator(PIC.line(side)).boundingBox(),
    scale = upright(side) ? p.sy : p.sx,
    sign = side === "top" || side === "left" ? 1 : -1,
    x = r.x + r.width / 2,
    y = r.y + r.height / 2,
    // พิกัดเมาส์เป็นจำนวนเต็มแบบเมาส์จริง
    move = Math.round((to - now) * scale) * sign,
    want = now + (move * sign) / scale;
  // เส้นยาวเต็มภาพ จับห่างจากกลาง ไม่โดนเส้นแบ่งก่อนกับหลังที่ตัดกันพอดีกลางภาพ
  const [gx, gy] = upright(side) ? [x - r.width * 0.23, y] : [x, y - r.height * 0.23];
  await t.page.mouse.move(gx, gy);
  await t.page.mouse.down();
  const at = await t.shotsSoFar(),
    from = Date.now();
  await t.page.mouse.move(upright(side) ? gx : gx + move / 2, upright(side) ? gy + move / 2 : gy, { steps: 6 });
  const loupe = await t.enc((css) => {
    const e = [...document.querySelectorAll(css)].find(window.__see.seen),
      r = e?.getBoundingClientRect();
    return (
      r && {
        w: r.width,
        h: r.height,
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      }
    );
  }, PIC.loupe);
  if (side === "top") await t.shot(`ตัดขอบ-กำลังลาก-${t.dpr}`, WIN);
  await t.page.mouse.move(upright(side) ? gx : gx + move, upright(side) ? gy + move : gy, { steps: 6 });
  const during = (await t.shotsSoFar()) - at,
    // มือหยุดเกินช่วงรอหนึ่งครั้งขอได้หนึ่งภาพ เครื่องที่ช้าลากนานกว่าจึงขอได้มากกว่า
    most = Math.floor((Date.now() - from) / HOLD) + 1;
  await t.page.mouse.up();
  return { want, scale, loupe, during, most };
}

async function dragLines(t) {
  await t.tab("crop");
  const busy = [];
  for (const [side, to] of Object.entries({ top: 300, bottom: 260, left: 420, right: 380 })) {
    const { want, scale, loupe, during, most } = await drag(t, side, to),
      // หนึ่งจุดของจอเท่ากับหลายจุดภาพ และสี 4:2:0 อาจปัดเป็นเลขคู่ให้
      slack = 1 / scale + 1.01;
    await t.until(
      ([side, want, slack]) => Math.abs((window.__enc.shots.at(-1).job.crop?.[side] ?? 0) - want) <= slack,
      [side, want, slack],
      3000,
    );
    const got = (await crop(t))[side];
    t.check(
      `จอ ${t.dpr * 100}% ลากเส้น${SIDES[side]}ไป ${Math.round(want)} จุดภาพ ได้เลขตรง`,
      Number.isInteger(got) && Math.abs(got - want) <= slack,
      {
        ได้: got,
        ต้องได้ราว: Math.round(want),
        คลาดได้: +slack.toFixed(1),
      },
    );
    t.same(
      `จอ ${t.dpr * 100}% ช่องขอบ${SIDES[side]}ขึ้นเลขเดียวกับที่ส่งไป Rust`,
      (await t.control(`crop.${side}`)).value,
      String(got),
    );
    t.check(
      `จอ ${t.dpr * 100}% ลากเส้น${SIDES[side]}มีแว่นขยายอยู่ในจอ`,
      loupe && loupe.w >= 80 && loupe.h >= 80 && loupe.inside,
      loupe,
    );
    busy.push({ during, most });
  }
  t.check(
    "ลากอยู่ไม่ขอภาพใหม่ทุกจุด",
    busy.every((b) => b.during <= b.most),
    busy,
  );
  await linesMatch(t, `จอ ${t.dpr * 100}% หลังลาก`, await crop(t));
}

async function arrows(t) {
  await t.tab("crop");
  for (const [side, key] of Object.entries(IN)) {
    await t.put(`crop.${side}`, 100);
    await t.page.locator(PIC.line(side)).focus();
    await t.page.keyboard.press(key);
    const one = await t.landed(`crop.${side}`, 101);
    await t.page.keyboard.press(`Shift+${key}`);
    const ten = await t.landed(`crop.${side}`, 111);
    t.same(`เส้น${SIDES[side]} ลูกศรทีละหนึ่ง Shift ทีละสิบ`, [one, ten], [101, 111]);
  }
  await t.put("crop.top", 4);
  await t.page.locator(PIC.line("top")).focus();
  await t.page.keyboard.press("Shift+ArrowUp");
  t.same("ลูกศรเลยขอบภาพ หยุดที่ศูนย์ ไม่ติดลบ", await t.landed("crop.top", 0), 0);
}

async function odd(t) {
  await t.tab("crop");
  await t.type("crop.top", 137);
  t.check("เลขคี่กับสี 4:2:0 บอกเหตุผลติดช่อง", await t.reads(PIC.why("crop.top"), /คู่|คี่/));
  const why = await t.page.getAttribute(PIC.apply, "title");
  t.check(
    "มีเลขคี่ที่ใช้ไม่ได้ ปุ่มใช้กดไม่ได้และบอกเหตุผล",
    (await t.page.getAttribute(PIC.apply, "aria-disabled")) === "true" && /คี่/.test(why ?? ""),
    why,
  );
  await t.shot("ตัดขอบ-เลขคี่", WIN);
  for (const side of Object.keys(SIDES)) {
    await t.type(`crop.${side}`, 137);
    await t.tap(PIC.even(side));
    t.same(`ปุ่มปัดเป็นเลขคู่ของขอบ${SIDES[side]}`, await t.landed(`crop.${side}`, 138), 138);
  }
  t.check(
    "แก้เป็นเลขคู่แล้วเหตุผลหาย",
    await t.until((css) => ![...document.querySelectorAll(css)].some(window.__see.seen), PIC.why("crop.top")),
  );
  await t.type("crop.top", 99999);
  const { top = 0, bottom = 0 } = await crop(t);
  t.check("พิมพ์เกินความสูงภาพ ไม่ส่งค่าที่ไม่เหลือภาพ", top + bottom < 1080, { top, bottom });
}

async function all(t) {
  for (const [name, run] of [
    ["ใช้ค่าที่หาให้", useFound],
    ["ลากเส้น", dragLines],
    ["ลูกศร", arrows],
    ["เลขคี่", odd],
  ])
    await t.part(name, async () => {
      await t.stay(0);
      await run(t);
    });
  await t.part("ปิดทั้งหมวด", async () => {
    await t.stay(0);
    await t.put("crop.top", 40);
    await t.tap(PIC.off);
    await t.until(() => Object.values(window.__enc.shots.at(-1).job.crop ?? {}).every((n) => n === 0));
    t.check(
      "ปิดหมวดตัดขอบแล้วไม่ตัดอะไร",
      Object.values(await crop(t)).every((n) => n === 0),
      await crop(t),
    );
  });
}
async function other(t) {
  // Rust ตัดก่อนแปลงสี เลขคี่ใช้ได้ไหมจึงดูสีของต้นฉบับ ไม่เกี่ยวกับสีของไฟล์ใหม่ (problems_filters.rs)
  for (const [n, name, why] of [
    [0, "ต้นฉบับ 4:4:4 ไฟล์ใหม่ 4:2:0 ตัดเลขคี่ได้", 0],
    [3, "ต้นฉบับ 4:2:0 ไฟล์ใหม่ 4:4:4 ตัดเลขคี่ไม่ได้", 1],
  ])
    await t.part(name, async () => {
      await t.open(n);
      await t.tab("crop");
      await t.type("crop.top", 21);
      await t.landed("crop.top", 21);
      t.same(`${name} หน้าจอบอกตรงกับ Rust`, await t.count(PIC.why("crop.top")), why);
      await t.cancel();
    });
  await t.part("DVD", async () => {
    await t.open(1);
    await t.tab("crop");
    await t.tap(PIC.use("crop"));
    await t.landed("crop.left", 8);
    await t.drawn();
    const p = await t.enc((css) => window.__pic.picture(css), PIC.before);
    t.check("DVD ภาพบนจอเป็น 16:9 ไม่บี้", Math.abs(p.width / p.height - 16 / 9) < 0.02, +(p.width / p.height).toFixed(3));
    await linesMatch(t, "DVD จุดภาพไม่เป็นสี่เหลี่ยมจัตุรัส", { top: 0, bottom: 0, left: 8, right: 8 });
    await t.cancel();
  });
  await t.part("วิดีโอแนวตั้ง", async () => {
    await t.open(2);
    await t.put("crop.left", 30);
    await t.drawn();
    await linesMatch(t, "แนวตั้ง", { top: 0, bottom: 0, left: 30, right: 0 });
    await t.shot("ตัดขอบ-แนวตั้ง", WIN);
    await t.cancel();
  });
}

const at = (dpr) => ({
  name: `ตัดขอบ จอ ${dpr * 100}%`,
  dpr,
  run: (t) => all({ ...t, dpr }),
  sim: { seed: [{ file: "edges" }, { file: "main" }] },
});
/** ชุดตั้งต้นเดิมแต่ไฟล์ใหม่เก็บสีเต็ม */
const HQ_444 = { ...PRESETS.find((p) => p.id === "matroska-h265-hq").spec.video, chroma: "444" };
export const cropScenes = [
  at(1),
  at(1.25),
  {
    name: "ตัดขอบ สีและจุดภาพแบบอื่น",
    run: other,
    sim: {
      seed: [{ file: "full444" }, { file: "dvd" }, { file: "vertical" }, { file: "main", spec: { video: HQ_444 } }],
    },
  },
];
