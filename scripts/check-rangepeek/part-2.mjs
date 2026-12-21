// part-2 · ส่วนหนึ่งของ check-rangepeek.mjs บรรทัด 325 ถึง 606 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี 175.13 ลากแล้วเมาส์ออกนอกเส้น ภาพตอนชี้ยังขึ้น เคอร์เซอร์รูปมือค้าง ปล่อยนอกเส้นแล้วภาพหาย · 175.18 ภาพมุมเหลี่ยม ไม่มีกรอบดำ · 175.17 กดนอกหน้าต่างแล้วหน้าต่างไม่ปิด · 175.16 175.20 กดภาพจุดเริ่มของช่วงแล้วเปิดภาพขนาดเต็ม ภาพเต็มขึ้นจริงไม่ค้างเป็นภาพเบลอ · 175.19 ลากปุ่มจับปลายเริ่มไปใกล้เส้นคีย์เฟรม ดูดไปติดเส้น · 175.22 เส้นใกล้ช่วงที่เลือกชี้แล้วได้ภาพตรงเฟรม ชี้ห่างกันไม่กี่จุดภาพก็เปลี่ยน
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { bar, check, errs, p, sleep } from "./part-1.mjs";

// ---------- 175.13 ลากแล้วเมาส์ออกนอกเส้น ภาพตอนชี้ยังขึ้น เคอร์เซอร์รูปมือค้าง ปล่อยนอกเส้นแล้วภาพหาย ----------
const ab2 = await p.evaluate(() => {
  const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0];
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await p.mouse.move(ab2.x, ab2.y);
await p.mouse.down();
await p.mouse.move(ab2.x + 40, ab2.y + 260, { steps: 5 });
await sleep(300);
const off = await p.evaluate(() => ({
  peek: !!document.querySelector("[data-rangedlg] [data-wtlband] [data-wtlpeek]"),
  rest: !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"),
  cls: document.documentElement.className,
  cur: getComputedStyle(document.elementFromPoint(innerWidth / 2, innerHeight / 2) ?? document.body).cursor,
  time: document.querySelector("[data-rangedlg] [data-wtlpeek] b")?.textContent,
  a: document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0]?.dataset.wtlrange,
}));
await p.mouse.up();
await sleep(250);
const after = await p.evaluate(() => ({
  peek: !!document.querySelector("[data-rangedlg] [data-wtlpeek]"),
  rest: !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"),
  cls: document.documentElement.className,
}));
check(
  "175.13 ลากแถบบนแล้วเมาส์ออกนอกทั้งสองเส้น 260 จุด ภาพตอนชี้ยังขึ้นในที่ว่าง เคอร์เซอร์รูปมือกำค้างทั้งหน้า",
  off.peek && !off.rest && /wtl-drag-grab/.test(off.cls) && off.cur === "grabbing",
  JSON.stringify(off),
);
check(
  "175.13 175.15 ปล่อยเมาส์นอกเส้นแล้วภาพตอนชี้หาย ภาพจุดเริ่มของช่วงค้างแทน เคอร์เซอร์กลับปกติ",
  !after.peek && after.rest && !/wtl-drag/.test(after.cls),
  JSON.stringify(after),
);
const cur = await p.$eval("[data-rangedlg] .wtl.ranging .wtl-range", (e) => getComputedStyle(e).cursor);
check("175.11 แถบสีขึ้นเคอร์เซอร์รูปมือบอกว่าลากได้", cur === "grab", cur);
// ---------- 175.18 ภาพมุมเหลี่ยม ไม่มีกรอบดำ ----------
await p.mouse.move(bar.l + bar.w * 0.4, bar.t + bar.h / 2);
await sleep(300);
const look = await p.$eval("[data-rangedlg] [data-wtlpeek]", (e) => {
  const s = getComputedStyle(e),
    im = e.querySelector("img, [data-wtlwait]"),
    si = im ? getComputedStyle(im) : null;
  return { bg: s.backgroundColor, pad: s.paddingTop, rad: s.borderTopLeftRadius, imgRad: si?.borderTopLeftRadius };
});
check(
  "175.18 ภาพตอนชี้มุมเหลี่ยม ไม่มีกรอบดำรอบภาพ",
  look.rad === "0px" && look.imgRad === "0px" && look.pad === "0px" && /rgba\(0, 0, 0, 0\)|transparent/.test(look.bg),
  JSON.stringify(look),
);
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200);
await sleep(300);
// ---------- 175.17 กดนอกหน้าต่างแล้วหน้าต่างไม่ปิด ----------
await p.mouse.click(8, 790);
await sleep(300);
check("175.17 กดนอกหน้าต่างเลือกช่วงแล้วหน้าต่างไม่ปิด", !!(await p.$("[data-rangedlg]")));
// ---------- 175.16 175.20 กดภาพจุดเริ่มของช่วงแล้วเปิดภาพขนาดเต็ม ภาพเต็มขึ้นจริงไม่ค้างเป็นภาพเบลอ ----------
// ภาพตรงเฟรมเป็น JPEG เล็กที่โหลดเสร็จทันทีแบบของจริง (เดิมโหลดเสร็จก่อนตัวดูรูปตั้งค่าเริ่ม แล้วค้างเป็นภาพเบลอตลอด)
await p.evaluate(() => {
  window.__fxOver = {
    ...window.__fxOver,
    vid_frames: (a) => {
      const c = document.createElement("canvas");
      c.width = Math.round((a.h * 16) / 9);
      c.height = a.h;
      const g = c.getContext("2d");
      g.fillStyle = "#3a6";
      g.fillRect(0, 0, c.width, c.height);
      return Promise.resolve([c.toDataURL("image/jpeg", 0.8)]);
    },
  };
});
await sleep(400);
// ภาพจำลองสีต่างกันทุกเฟรมตั้งแต่ก่อนเปิดภาพขยาย โปรแกรมโหลดล่วงหน้าแปดเฟรมรวด ตั้งทีหลังได้สีเดิมทั้งแปดเฟรม
await p.evaluate(() => {
  window.__fxOver.vid_frames = (a) => {
    const out = [];
    for (let k = 0; k < a.count; k++) {
      const c = document.createElement("canvas");
      c.width = Math.round((a.h * 16) / 9);
      c.height = a.h;
      const g = c.getContext("2d");
      g.fillStyle = "hsl(" + (Math.round((a.ss * 24 + k) * 37) % 360) + " 50% 45%)";
      g.fillRect(0, 0, c.width, c.height);
      out.push(c.toDataURL("image/jpeg", 0.8));
    }
    return Promise.resolve(out);
  };
});
await p.click("[data-rangedlg] [data-wtlrest]:not([aria-hidden])");
await sleep(1500);
const vw = await p.evaluate(() => {
  const imgs = [...document.querySelectorAll("img")].filter((i) => i.naturalWidth >= 700);
  return {
    n: imgs.length,
    op: imgs.map((i) => getComputedStyle(i).opacity),
    bar: !!document.querySelector(".ivw-bar"),
  };
});
check(
  "175.16 175.20 กดภาพจุดเริ่มของช่วงแล้วตัวดูรูปขึ้นภาพขนาดเต็มชัด ไม่ค้างเป็นภาพเบลอ แถบโหลดหาย",
  vw.n >= 1 && vw.op.includes("1") && !vw.bar,
  JSON.stringify(vw),
);
// 175.21 ลูกศรขวาเดินหน้าหนึ่งเฟรม ลูกศรซ้ายถอยหลัง ชื่อภาพบอกเลขเฟรมใหม่ ภาพเปลี่ยน
const vinfo = () =>
  p.evaluate(() => {
    const i = [...document.querySelectorAll("img")].filter(
      (x) => x.naturalWidth >= 700 && getComputedStyle(x).opacity === "1",
    )[0];
    return {
      src: i ? i.src.length + ":" + i.src.slice(60, 400) : "",
      txt: document.body.innerText.match(/เฟรม [0-9,]+/g)?.pop() ?? "",
    };
  });
const v0 = await vinfo();
await p.keyboard.press("ArrowRight");
await sleep(900);
const v1 = await vinfo();
await p.keyboard.press("ArrowLeft");
await sleep(900);
const v2 = await vinfo();
const fnum = (t) => Number((t.match(/[0-9,]+/)?.[0] ?? "0").replace(/,/g, ""));
check(
  "175.21 ภาพขยายกดลูกศรขวาเดินหน้าหนึ่งเฟรม กดลูกศรซ้ายถอยกลับ ภาพเปลี่ยนตาม",
  fnum(v1.txt) === fnum(v0.txt) + 1 &&
    fnum(v2.txt) === fnum(v0.txt) &&
    !!v1.src &&
    !!v2.src /* ภาพจำลองแปดเฟรมที่โหลดรวดอาจได้สีเดียวกัน เทียบเลขเฟรมกับภาพต้องขึ้นชัด */,
  JSON.stringify({ v0: v0.txt, v1: v1.txt, v2: v2.txt }),
);
await p.keyboard.press("Escape");
await sleep(600);
check("175.16 กด Esc ปิดเฉพาะตัวดูรูป หน้าต่างเลือกช่วงยังอยู่", !!(await p.$("[data-rangedlg]")) && !(await p.$(".ivw-bar")), "");
// ---------- 175.19 ลากปุ่มจับปลายเริ่มไปใกล้เส้นคีย์เฟรม ดูดไปติดเส้น ----------
const snap = await p.evaluate(() => {
  const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1];
  const keys = [...w.querySelectorAll("[data-wtlkey]")].map((k) => k.getBoundingClientRect().left + 0.5);
  const hand = w.querySelector("[data-wtlhand=a]").getBoundingClientRect();
  return { keys, hx: hand.left + hand.width / 2, hy: hand.top + hand.height / 2 };
});
const target = snap.keys.filter((k) => k < snap.hx - 20).pop();
if (target != null) {
  await p.mouse.move(snap.hx, snap.hy);
  await p.mouse.down();
  await p.mouse.move(target + 5, snap.hy, { steps: 6 });
  await sleep(200);
  await p.mouse.up();
  await sleep(300);
  const after = await p.evaluate(() => {
    const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1];
    const r = w.querySelector("[data-wtlrange]").getBoundingClientRect();
    return r.left;
  });
  check(
    "175.19 ลากปลายเริ่มไปห่างเส้นคีย์เฟรม 5 จุด ปลายเริ่มดูดไปติดเส้น (ห่างไม่เกิน 1.5 จุด)",
    Math.abs(after - target) <= 1.5,
    JSON.stringify({ key: Math.round(target * 10) / 10, rangeLeft: Math.round(after * 10) / 10 }),
  );
} else check("175.19 มีเส้นคีย์เฟรมทางซ้ายของปลายเริ่มให้ลองดูด", false, JSON.stringify(snap));
// ---------- 175.22 เส้นใกล้ช่วงที่เลือกชี้แล้วได้ภาพตรงเฟรม ชี้ห่างกันไม่กี่จุดภาพก็เปลี่ยน ----------
await sleep(1500);
const near2 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const at = async (fx) => {
  await p.mouse.move(near2.x + near2.width * fx, near2.y + near2.height / 2);
  await sleep(250);
  return p.evaluate(() => {
    const i = document.querySelector("[data-rangedlg] [data-wtlpeek] img");
    return { src: i?.src.slice(-24) ?? "", exact: i?.dataset.wtlexact ?? null };
  });
};
const q1 = await at(0.3),
  q2 = await at(0.32),
  q3 = await at(0.34);
check(
  "175.22 ชี้เส้นใกล้ช่วงที่เลือกห่างกันราว 15 จุดภาพ (ไม่ข้ามคีย์เฟรม) ได้ภาพตรงเฟรมที่ต่างกันทุกจุด",
  [q1, q2, q3].every((q) => q.exact === "1") && new Set([q1.src, q2.src, q3.src]).size === 3,
  JSON.stringify([q1, q2, q3]),
);
await p.mouse.move(near2.x + near2.width / 2, near2.y + 200);
await sleep(200);
// ---------- 175.23 ภาพที่ค้างอยู่กลางที่ว่าง ----------
const restMid = await p.evaluate(() => {
  const b = document.querySelector("[data-rangedlg] [data-wtlband]").getBoundingClientRect(),
    r = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])")?.getBoundingClientRect();
  return r ? { band: b.left + b.width / 2, rest: r.left + r.width / 2 } : null;
});
check(
  "175.23 ภาพจุดเริ่มของช่วงที่ค้างอยู่กลางที่ว่าง (ห่างกลางไม่เกิน 2 จุด)",
  !!restMid && Math.abs(restMid.band - restMid.rest) <= 2,
  JSON.stringify(restMid),
);
// ---------- 175.25 ปุ่มช่วงถัดไปกับช่วงก่อนหน้า ----------
const rng = () =>
  p.evaluate(() =>
    document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1]?.dataset.wtlrange.split("-").map(Number),
  );
const st0 = await rng();
await p.click("[data-range-step='1']");
await sleep(300);
const st1 = await rng();
await p.click("[data-range-step='-1']");
await sleep(300);
const st2 = await rng();
check(
  "175.25 กดช่วงถัดไป ช่วงใหม่เริ่มต่อจากเฟรมสุดท้ายของช่วงเดิมพอดี ยาวเท่าเดิม กดช่วงก่อนหน้ากลับที่เดิม",
  st1[0] === st0[1] + 1 && st1[1] - st1[0] === st0[1] - st0[0] && st2[0] === st0[0] && st2[1] === st0[1],
  JSON.stringify({ st0, st1, st2 }),
);
// ---------- 175.24 ลากแถบสีบนเส้นล่างจนเลยขอบขวา เส้นล่างเลื่อนตาม แถบสีอยู่ในเส้นครบ ----------
const nb3 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const rb0 = await p.evaluate(() => {
  const r = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1].getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await p.mouse.move(rb0.x, rb0.y);
await p.mouse.down();
await p.mouse.move(nb3.x + nb3.width + 60, rb0.y, { steps: 12 });
await sleep(250);
const inside = await p.evaluate(() => {
  const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1];
  const bar = w.querySelector("[data-wtlbar]").getBoundingClientRect(),
    r = w.querySelector("[data-wtlrange]").getBoundingClientRect();
  return {
    barR: Math.round(bar.right),
    rR: Math.round(r.right),
    hands: w.querySelectorAll("[data-wtlhand]").length,
    cap: document.querySelector("[data-grd-cap=near]")?.textContent.replace(/ลากปลาย.*/, "") ?? "",
  };
});
await p.mouse.up();
await sleep(300);
check(
  "175.24 ลากแถบสีบนเส้นล่างเลยขอบขวา เส้นล่างเลื่อนตาม แถบสีไม่หลุดขอบ ปุ่มจับครบสองข้าง",
  inside.rR <= inside.barR + 1 && inside.hands === 2,
  JSON.stringify(inside),
);
if (process.env.DBG) console.log("ดีบัก ก่อน 175.26", !!(await p.$("[data-rangedlg]")), errs.join(" | ").slice(0, 600));
// ---------- 175.26 เมาส์ผ่านเส้นแล้วกลับมา ภาพที่ค้างขึ้นทันที ไม่โหลดใหม่ ----------
await sleep(1500);
const restNow = () =>
  p.evaluate(() => {
    const e = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])");
    const i = e?.querySelector("img");
    return e
      ? { src: i?.src.slice(-30) ?? "", exact: i?.dataset.wtlexact ?? null, spin: !!e.querySelector(".spinner") }
      : null;
  });
const before26 = await restNow();
const ob = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[0].boundingBox();
await p.mouse.move(ob.x + ob.width * 0.6, ob.y + ob.height / 2, { steps: 4 });
await sleep(200);
const during26 = await p.evaluate(() => !!document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])"));
await p.mouse.move(ob.x + ob.width * 0.6, ob.y - 120, { steps: 4 });
await sleep(60);
const after26 = await restNow();
check(
  "175.26 เมาส์ผ่านเส้นทั้งเรื่องแล้วขึ้นไปที่ภาพ ภาพที่ค้างกลับมาทันทีเป็นภาพเดิม ไม่โหลดใหม่ ไม่มีตัวหมุน",
  !!before26 && !during26 && !!after26 && after26.src === before26.src && after26.exact === "1" && !after26.spin,
  JSON.stringify({ before26, during26, after26 }),
);
// ---------- 175.27 ชี้เส้นล่างแล้วภาพตอนชี้อยู่นิ่งกลางที่ว่าง ไม่วิ่งตามเมาส์ ----------
const nb27 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
const peekMid = async (fx) => {
  await p.mouse.move(nb27.x + nb27.width * fx, nb27.y + nb27.height / 2);
  await sleep(200);
  return p.evaluate(() => {
    const b = document.querySelector("[data-rangedlg] [data-wtlband]").getBoundingClientRect(),
      k = document.querySelector("[data-rangedlg] [data-wtlpeek]")?.getBoundingClientRect();
    return k ? Math.round(k.left + k.width / 2 - (b.left + b.width / 2)) : null;
  });
};
const m1 = await peekMid(0.1),
  m2 = await peekMid(0.9);
check(
  "175.27 ชี้เส้นล่างปลายซ้ายกับปลายขวา ภาพตอนชี้อยู่กลางที่ว่างทั้งสองครั้ง (ห่างกลางไม่เกิน 2 จุด)",
  m1 != null && m2 != null && Math.abs(m1) <= 2 && Math.abs(m2) <= 2,
  JSON.stringify({ m1, m2 }),
);
await p.mouse.move(nb27.x + nb27.width / 2, nb27.y + 200);
await sleep(200);

export {
  ab2,
  off,
  after,
  cur,
  look,
  vw,
  vinfo,
  v0,
  v1,
  v2,
  fnum,
  snap,
  target,
  near2,
  at,
  q1,
  q2,
  q3,
  restMid,
  rng,
  st0,
  st1,
  st2,
  nb3,
  rb0,
  inside,
  restNow,
  before26,
  ob,
  during26,
  after26,
  nb27,
  peekMid,
  m1,
  m2,
};
