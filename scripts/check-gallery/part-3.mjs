// part-3 · ส่วนหนึ่งของ check-gallery.mjs บรรทัด 658 ถึง 986 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ระยะและข้อความบนจอ
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { A, check, p, segClick, sleep, txt, until } from "./part-1.mjs";
import { cellOf, pickMenu } from "./part-2.mjs";

// ---------- ระยะและข้อความบนจอ ----------
// หัวหน้าแถวเดียวเตี้ย 30 จุด เส้นใต้แถว ชื่อหน้ากับช่องค้นหาบนแถบชื่อโปรแกรม ตรงแนวตัวเรียง (BUGS ข้อ 203.17 ถึง 203.25 203.28)
const fit = await p.evaluate(() =>
  [...document.querySelectorAll("[data-gal-head] .galrow")].map((r) => ({
    sw: r.scrollWidth,
    cw: r.clientWidth,
    h: Math.round(r.getBoundingClientRect().height),
  })),
);
check(
  "203.18 1481.1 หัวหน้าสองแถว แถวละ 30 จุด ไม่ล้นที่จอ 1280 × 800",
  fit.length === 2 && fit.every((r) => r.sw <= r.cw && r.h === 30),
  JSON.stringify(fit),
);
const line = await p.$eval(
  "[data-gal-head]",
  (e) => getComputedStyle(e).borderBottomWidth + " " + getComputedStyle(e).borderBottomStyle,
);
check("203.17 เส้นแบ่งแนวนอนใต้หัวหน้า", line === "1px solid", line);
const dots = await p.evaluate(() => (document.querySelector("[data-gallery]")?.innerText ?? "").includes("·"));
check("ข้อความบนหน้าคลังภาพไม่มีจุดกลาง", !dots);
const hs = await p.evaluate(() => {
  const h = (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().height ?? 0);
  return {
    btn: h('[data-gal-head] [aria-label="กรองภาพ"] button'),
    dd: h("[data-gal-head] .dd"),
    lay: h('[data-gal-head] [aria-label="แบบหน้า"] button'),
  };
});
check(
  "203.20 ปุ่มกรอง ตัวเรียง ปุ่มแบบหน้า สูง 24 จุดเท่ากัน",
  hs.btn === 24 && hs.dd === 24 && hs.lay === 24,
  JSON.stringify(hs),
);
const bar = await p.evaluate(() => {
  const b = document.querySelector("[data-ttl-slot] [data-gal-bar]");
  const s = b?.querySelector(".search");
  const g = document.querySelector("[data-gal-sortgrp]");
  const br = b?.getBoundingClientRect(),
    sr = s?.getBoundingClientRect(),
    gr = g?.getBoundingClientRect();
  return b && s && g
    ? {
        shelf: b.classList.contains("shelf-ttl"),
        title: !!b.querySelector("[data-gal-title]"),
        bg: getComputedStyle(s).backgroundColor,
        radius: getComputedStyle(s).borderTopLeftRadius,
        sL: Math.round(sr.left * 10) / 10,
        gL: Math.round(gr.left * 10) / 10,
        gapR: Math.round(br.right - sr.right),
      }
    : null;
});
check(
  "203.21 203.22 ชื่อหน้ากับช่องค้นหาอยู่บนแถบชื่อโปรแกรม ใช้โครงแถบบนของชั้นวาง",
  !!bar && bar.shelf && bar.title,
  JSON.stringify(bar),
);
check(
  "203.22 ช่องค้นหาพื้นชมพู มุมมน แบบชั้นวาง",
  !!bar && !["rgb(255, 255, 255)", "rgba(0, 0, 0, 0)", "transparent"].includes(bar.bg) && bar.radius !== "0px",
  bar && bar.bg + " " + bar.radius,
);
check("203.24 ช่องค้นหาชิดขวาสุดของแถบ (ห่างขอบไม่เกิน 10 จุด)", !!bar && bar.gapR <= 10, bar && String(bar.gapR));
check(
  "203.25 ขอบซ้ายช่องค้นหาตรงกลุ่มตัวเรียง (ต่างไม่เกิน 1 จุด)",
  !!bar && Math.abs(bar.sL - bar.gL) <= 1,
  bar && `${bar.sL} กับ ${bar.gL}`,
);
const sortT = await txt("[data-gal-head] .dd");
check("203.28 ตัวเรียงขึ้นต้นด้วยคำว่า เรียง", (sortT ?? "").startsWith("เรียง"), sortT);
// ป้ายหัวใจ บันทึกแล้ว อยู่ใต้ภาพ ไม่ทับภาพ (203.19) · เส้นแบ่งระหว่างกลุ่ม (203.23)
await segClick("แบบหน้า", "แยกตามเรื่อง");
await sleep(300);
const mk2 = await p.evaluate(() =>
  [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => {
    const img = c.querySelector(".gimg").getBoundingClientRect();
    return {
      over: !!c.querySelector(".gmark"),
      below: [...c.querySelectorAll("[data-gal-liked], [data-gal-saved], [data-gal-lost]")].every(
        (m) => m.getBoundingClientRect().top >= img.bottom - 0.5 && !!m.closest(".gcap"),
      ),
      n: c.querySelectorAll("[data-gal-liked], [data-gal-saved], [data-gal-lost]").length,
    };
  }),
);
check(
  "203.19 ป้ายหัวใจ บันทึกแล้ว ไฟล์หาย อยู่ในบรรทัดใต้ภาพ ไม่ลอยทับภาพ",
  mk2.some((x) => x.n) && mk2.every((x) => !x.over && x.below),
  JSON.stringify(mk2.slice(0, 4)),
);
const sep = await p.evaluate(() =>
  [...document.querySelectorAll("[data-gal-group]")].map((g) => getComputedStyle(g).borderTopWidth),
);
check(
  "203.23 เส้นแบ่งระหว่างหนังแต่ละเรื่อง กลุ่มแรกไม่มีเส้น กลุ่มถัดไปมีเส้น 1 จุด",
  sep.length >= 2 && sep[0] === "0px" && sep.slice(1).every((w) => w === "1px"),
  JSON.stringify(sep),
);

// ไอคอนบนปุ่มหัวหน้า (203.33)
const ic = await p.evaluate(() => ({
  btn: [...document.querySelectorAll("[data-gal-head] .seg button")].map((b) => !!b.querySelector("svg")),
  dd: !!document.querySelector("[data-gal-head] .dd svg:first-child"),
}));
check(
  "203.33 ทุกปุ่มกรอง ปุ่มแบบหน้า และตัวเรียงมีไอคอน",
  ic.btn.length === 9 && ic.btn.every(Boolean) && ic.dd,
  JSON.stringify(ic),
);
// บรรทัดใต้ภาพช่องคงที่ ไอคอนบันทึกสีเขียว (203.34 203.37)
const capA = await p.evaluate(() =>
  [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => {
    const cap = c.querySelector(".gcap");
    const t = cap.children[2]?.getBoundingClientRect(),
      img = c.querySelector(".gimg").getBoundingClientRect();
    return {
      cols: getComputedStyle(cap).gridTemplateColumns.split(" ").length,
      tX: Math.round(t.left - img.left),
      sv: c.querySelector("[data-gal-saved] svg")?.getAttribute("stroke") ?? null,
    };
  }),
);
check(
  "203.37 บรรทัดใต้ภาพ 4 ช่อง เวลาเริ่มแนวเดียวกันทุกภาพ",
  capA.length > 0 && capA.every((x) => x.cols === 4) && new Set(capA.map((x) => x.tX)).size === 1,
  JSON.stringify(capA.slice(0, 4)),
);
check(
  "203.34 ไอคอนบันทึกแล้วสีเขียว",
  capA.some((x) => x.sv) && capA.filter((x) => x.sv).every((x) => x.sv === "seagreen"),
  JSON.stringify(capA.map((x) => x.sv)),
);
// หัวเมนูชื่อยาววิ่งวนด้วย transform เมนูไม่หด (203.35 203.42)
await p.click(cellOf(480), { button: "right" });
await until(() => p.$("[data-gal-menu]"), 3000);
// หัวเมนูมีบรรทัดที่สองบอกเวลาและเฟรมของภาพ ตรึงไม่วิ่ง เส้นใต้หัวอยู่ใต้บรรทัดนี้ (203.56)
const mhs = await p.evaluate(() => {
  const m = document.querySelector("[data-gal-menu]"),
    h = m.querySelector(".mm-head"),
    s = m.querySelector("[data-mmheadsub]");
  return {
    head: h.textContent,
    sub: s?.textContent ?? null,
    anim: s ? getComputedStyle(s).animationName : null,
    hb: getComputedStyle(h).borderBottomWidth,
    sb: s ? getComputedStyle(s).borderBottomWidth : null,
    below: s ? s.getBoundingClientRect().top >= h.getBoundingClientRect().bottom - 0.5 : false,
  };
});
const cellCap = await p.evaluate(
  (sel) => document.querySelector(sel)?.closest("[data-gal-cell]")?.querySelector(".gcap")?.textContent ?? "",
  cellOf(480),
);
const hsFrame = /เฟรม ([\d,]+)$/.exec(mhs.sub ?? "")?.[1];
check(
  "203.56 หัวเมนูคลังภาพบรรทัดที่สองบอกเวลาและเฟรมของภาพที่คลิก ตรึงไม่วิ่ง เส้นใต้หัวย้ายมาใต้บรรทัดนี้",
  !!mhs.sub &&
    /^(เวลา \d+:\d\d(:\d\d)?\.\d{3}\s+)?เฟรม [\d,]+$/.test(mhs.sub) &&
    !!hsFrame &&
    cellCap.includes(hsFrame) &&
    !/เฟรม|\d:\d\d/.test(mhs.head) &&
    mhs.anim === "none" &&
    mhs.hb === "0px" &&
    mhs.sb === "1px" &&
    mhs.below,
  JSON.stringify({ hs: mhs, cellCap }),
);
await p.evaluate(() => {
  const r = document.querySelector("[data-gal-menu] .mm-run");
  if (r) r.textContent = "ชื่อเรื่องยาวมากสำหรับทดสอบการวิ่งของหัวเมนู ".repeat(3);
});
await sleep(1200);
const run1 = await p.evaluate(() => {
  const m = document.querySelector("[data-gal-menu]");
  const h = m?.querySelector(".mm-head"),
    r = h?.querySelector(".mm-run");
  return m && r
    ? {
        w: Math.round(m.getBoundingClientRect().width),
        x: new DOMMatrix(getComputedStyle(r).transform).m41,
        anim: getComputedStyle(r).animationName,
        ov: h.dataset.ov ?? "",
        indent: getComputedStyle(h).textIndent,
      }
    : null;
});
await sleep(1500);
const run2 = await p.evaluate(() => {
  const m = document.querySelector("[data-gal-menu]");
  const r = m?.querySelector(".mm-run");
  return m && r
    ? { w: Math.round(m.getBoundingClientRect().width), x: new DOMMatrix(getComputedStyle(r).transform).m41 }
    : null;
});
check(
  "203.35 ชื่อยาวบนหัวเมนูวิ่งเองด้วย transform ไม่ใช้ text-indent",
  !!run1 && run1.anim === "mm-head-run" && !!run1.ov && run1.indent === "0px",
  JSON.stringify(run1),
);
check(
  "203.42 ระหว่างชื่อวิ่ง เมนูกว้างเท่าเดิม และชื่อเลื่อนต่อ ไม่หยุด",
  !!run1 && !!run2 && run1.w === run2.w && Math.abs(run2.x - run1.x) > 1,
  JSON.stringify({ run1, run2 }),
);
await p.keyboard.press("Escape");
await sleep(200);

// ปลายขวาช่องค้นหาตรงขอบไฮไลต์ปุ่มแถวล่าง (203.43)
const endR = await p.evaluate(() => {
  const s = document.querySelector("[data-gal-bar] .search")?.getBoundingClientRect().right ?? 0;
  const b = [...document.querySelectorAll("[data-gal-head] .seg button, [data-gal-sortgrp]")].map(
    (x) => x.getBoundingClientRect().right,
  );
  return { s: Math.round(s * 10) / 10, near: Math.min(...b.map((r) => Math.abs(r - s))) };
});
check("203.43 ปลายขวาช่องค้นหาตรงขอบปุ่มแถวล่าง (ต่างไม่เกิน 1 จุด)", endR.near <= 1, JSON.stringify(endR));
// กดดูภาพเต็มจอจากเมนูหลังรายการคำนวณใหม่ระหว่างเมนูเปิด (203.44 ภาพที่เมนูจำไว้เป็นชิ้นเก่า หาด้วยรหัสแทน)
await p.click(cellOf(480), { button: "right" });
await until(() => p.$("[data-gal-menu]"), 3000);
await p.evaluate(
  async ({ A }) => {
    const lib = await window.__TAURI_INTERNALS__.invoke("get_library");
    const m = lib.movies.find((x) => x.id === A.id);
    window.__emit("movie-updated", structuredClone(m));
  },
  { A },
);
await sleep(400);
await pickMenu("ดูภาพเต็มจอ");
const bigOk = await until(() => p.$(".ivw-btn"), 3000);
check("203.44 รายการคำนวณใหม่ระหว่างเมนูเปิด กดดูภาพเต็มจอแล้วตัวดูรูปยังเปิด", !!bigOk);
await p.keyboard.press("Escape");
await sleep(400);

// ภาพเต็มจอคลิกขวาได้ เมนูลอยทับตัวดูรูป ไม่มีข้อดูภาพเต็มจอ (203.39)
await p.click(cellOf(480));
await until(() => p.$(".ivw-btn"), 4000);
await sleep(400);
await p.mouse.click(640, 400, { button: "right" });
await sleep(400);
const vm = await p.evaluate(() => {
  const m = document.querySelector("[data-gal-menu]");
  const v = [...document.querySelectorAll("*")].find(
    (e) => e.querySelector?.(".ivw-btn") && getComputedStyle(e).position === "fixed",
  );
  return m
    ? {
        onv: m.hasAttribute("data-onviewer"),
        items: [...m.querySelectorAll("[role=menuitem]")].map((x) => x.textContent.trim()),
        mz: +getComputedStyle(m).zIndex || 0,
        vz: v ? +getComputedStyle(v).zIndex || 0 : -1,
        top:
          document
            .elementFromPoint(m.getBoundingClientRect().left + 20, m.getBoundingClientRect().top + 40)
            ?.closest("[data-gal-menu]") === m,
      }
    : null;
});
check("203.39 คลิกขวาในภาพเต็มจอขึ้นเมนูของภาพนั้น ลอยทับตัวดูรูป", !!vm && vm.onv && vm.top, JSON.stringify(vm));
check(
  "203.39 เมนูในภาพเต็มจอไม่มีข้อดูภาพเต็มจอ แต่มีบันทึก คัดลอก หัวใจ",
  !!vm &&
    !vm.items.some((t) => t.startsWith("ดูภาพเต็มจอ")) &&
    vm.items.some((t) => t.startsWith("บันทึกภาพ")) &&
    vm.items.some((t) => t.startsWith("คัดลอก")),
  vm && vm.items.join(" | "),
);
await p.keyboard.press("Escape");
await sleep(200);
await p.keyboard.press("Escape");
await sleep(300);

// ช่องที่ยังไม่มี ใส่หัวใจเปล่ากับไอคอนบันทึกสีจาง (203.40)
const slots = await p.evaluate(() =>
  [...document.querySelectorAll("[data-gallery] [data-gal-cell]")].map((c) => {
    const k = c.querySelectorAll(".gcap .galmk");
    return {
      a: k[0]?.querySelector("svg")
        ? k[0].querySelector("[data-gal-liked]")
          ? "หัวใจ"
          : k[0].querySelector("[data-gal-noliked]")
            ? "หัวใจเปล่า"
            : "?"
        : "ว่าง",
      b: k[1]?.querySelector("svg")
        ? k[1].querySelector("[data-gal-saved]")
          ? "บันทึก"
          : k[1].querySelector("[data-gal-lost]")
            ? "หาย"
            : k[1].querySelector("[data-gal-nosaved]")
              ? "ยังไม่บันทึก"
              : "?"
        : "ว่าง",
      op: +getComputedStyle(c.querySelector(".galmk-off") ?? c).opacity,
    };
  }),
);
check(
  "203.40 ทุกภาพช่องหัวใจกับช่องบันทึกไม่ว่าง ที่ยังไม่มีเป็นไอคอนจาง",
  slots.length > 0 &&
    slots.every((x) => x.a !== "ว่าง" && x.b !== "ว่าง" && x.a !== "?" && x.b !== "?") &&
    slots.some((x) => x.a === "หัวใจเปล่า" || x.b === "ยังไม่บันทึก") &&
    slots.filter((x) => x.a === "หัวใจเปล่า" || x.b === "ยังไม่บันทึก").every((x) => x.op < 0.6),
  JSON.stringify(slots),
);

// แผงข้อมูลรูปของภาพที่บันทึกแล้วมีขนาดไฟล์กับฟอร์แมต อ่านผ่าน MediaInfo (203.46)
await p.click(cellOf(120));
await until(() => p.$(".ivw-btn"), 4000);
await sleep(500);
await p.evaluate(() => document.querySelector('.ivw-btn[title="ข้อมูลรูป"]')?.click());
await sleep(500);
const ivInfo = await p.evaluate(() => {
  const t = document.body.innerText;
  const after = (k) => {
    const i = t.indexOf(k);
    return i < 0
      ? null
      : t
          .slice(i + k.length, i + k.length + 30)
          .trim()
          .split("\n")[0];
  };
  return { size: after("ขนาดไฟล์"), fmt: after("ฟอร์แมต"), folder: after("โฟลเดอร์") };
});
check(
  "203.46 ภาพที่บันทึกแล้ว แผงข้อมูลรูปขึ้นขนาดไฟล์ ฟอร์แมต และโฟลเดอร์ ไม่เป็นขีด",
  !!ivInfo.size && ivInfo.size !== "—" && !!ivInfo.fmt && ivInfo.fmt !== "—" && !!ivInfo.folder,
  JSON.stringify(ivInfo),
);

export {
  fit,
  line,
  dots,
  hs,
  bar,
  sortT,
  mk2,
  sep,
  ic,
  capA,
  mhs,
  cellCap,
  hsFrame,
  run1,
  run2,
  endR,
  bigOk,
  vm,
  slots,
  ivInfo,
};
