// ตัวตรวจหน้าครอปละเอียด ปุ่ม/เส้นแบ่ง/สี และเมนูคลิกขวาล่าสุด (BUGS ข้อ 660–676)
// ใช้กับโปรแกรมโหมดพัฒนาที่เปิดอยู่ผ่าน CDP · node scripts/check-crop-ui.mjs
// ใช้หนังตัวอย่างที่สร้างเอง ไม่แตะเรื่องจริงในคลัง จบแล้วคืนทุกอย่าง (lib/sample-adult.mjs)
import { connect, sleep } from "./lib/cdp-client.mjs";
import { SAMPLE, sampleAdult } from "./lib/sample-adult.mjs";

const c = await connect();
let pass = 0,
  fail = 0;
const ok = (cond, name, detail = "") => {
  console.log(cond ? "✅" : "❌", name, detail);
  if (cond) pass++;
  else fail++;
};
const ev = (fn) => c.evaluate(`(${fn})()`);
const closeAll = async () => {
  for (let i = 0; i < 4; i++) {
    await c.key("Escape");
    await sleep(120);
  }
};

const sample = await sampleAdult(c);
try {
  await closeAll();
  await ev(() => {
    const b = [...document.querySelectorAll(".nav")].find((x) => x.innerText.includes("คลังหนังผู้ใหญ่"));
    if (b) b.click();
  });
  await sleep(500);
  await sample.show("DEMO");

  const iconColors = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    const card = s?.querySelector(".book");
    if (!card) return null;
    return {
      badge: getComputedStyle(card.querySelector(".bn2 .badge")).backgroundColor,
      link: getComputedStyle(card.querySelector(".bn2 .linkb svg")).stroke,
      star: getComputedStyle(card.querySelector(".bn2 .star svg")).stroke,
    };
  });
  ok(
    ["rgb(141, 187, 232)", "rgb(242, 199, 110)"].includes(iconColors?.badge) &&
      iconColors?.link === "rgb(176, 53, 100)" &&
      iconColors?.star === "rgb(218, 165, 32)",
    "668 ไอคอน +/ลิงก์/ดาว ยังใช้สีเดิม",
    JSON.stringify(iconColors),
  );

  const book = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    const b = [...s.querySelectorAll(".book")].find((x) => x.dataset.movie === "DEMO 005");
    return {
      title: b?.getAttribute("data-movie") ?? null,
      chips: s?.querySelectorAll("[data-jav-chip-act]").length ?? 0,
    };
  });
  if (!book.title) throw new Error("ไม่พบหนังตัวอย่างบนชั้น");
  const already = await c.evaluate(
    `(() => { const b = document.querySelector('.book[data-movie=${JSON.stringify(book.title)}]'); return !!b && b.getAttribute('aria-pressed') === 'true' && !!document.querySelector('[data-detail]'); })()`,
  );
  if (!already) await c.click(`.book[data-movie=${JSON.stringify(book.title)}]`);
  await sleep(700);

  const cardBtn = await ev(() => {
    const w = document.querySelector("[data-link-where]");
    const f = document.querySelector("[data-link-reveal]");
    if (!w || !f) return null;
    return {
      tag: w.tagName,
      text: w.innerText,
      folderColor: getComputedStyle(f).color,
      folderRight: f.getBoundingClientRect().right,
      cardRight: w.getBoundingClientRect().right,
      note: [...w.querySelectorAll("span.small")].find((s) => s.innerText.includes("ปกเก็บ"))?.innerText ?? "",
    };
  });
  ok(
    cardBtn?.tag === "BUTTON" &&
      cardBtn.text.includes("ปกจับคู่") &&
      cardBtn.folderColor === "rgb(176, 53, 100)" &&
      cardBtn.cardRight - cardBtn.folderRight < 20,
    "669–671 การ์ดปกจับคู่เป็นปุ่ม สีชมพู ไอคอนอยู่ขวา",
    JSON.stringify(cardBtn),
  );

  const chips = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    const list = [...s.querySelectorAll("[data-jav-chip-act]")];
    const first = list[0];
    if (!first) return { n: 0 };
    const r = first.getBoundingClientRect();
    first.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
    return { n: list.length };
  });
  await sleep(300);
  const menuItems = await ev(() => [...document.querySelectorAll(".mm-item")].map((x) => x.innerText.trim()));
  ok(
    chips.n > 0 && menuItems.includes("ไปหน้านักแสดง") && (menuItems.includes("กดถูกใจ") || menuItems.includes("เลิกถูกใจ")),
    "672 คลิกขวาที่ชื่อนักแสดงมีสองเมนู",
    menuItems.join(" · "),
  );
  await closeAll();

  await ev(() => {
    const b = document.querySelector("[data-pageslot=adult] .book[aria-pressed=true]");
    if (b) {
      const r = b.getBoundingClientRect();
      b.dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 20 }),
      );
    }
  });
  await sleep(300);
  const movieMenu = await ev(() => [...document.querySelectorAll(".mm-item")].map((x) => x.innerText.trim()));
  ok(
    movieMenu.includes("ไปหน้านักแสดง"),
    "673 คลิกขวาที่หนังมีเมนูไปหน้านักแสดง",
    movieMenu.filter((t) => t.includes("นักแสดง")).join(" · "),
  );
  await closeAll();

  await c.click("[data-link-recrop]");
  await sleep(900);
  const direct = await ev(() => ({
    slots: [...document.querySelectorAll("[data-pageslot]")]
      .filter((e) => getComputedStyle(e).display !== "none")
      .map((e) => e.getAttribute("data-pageslot")),
    linkTable: [...document.querySelectorAll("[data-link-table]")].some((e) => e.offsetParent !== null),
    crop: !!document.querySelector("[data-crop]"),
  }));
  ok(
    direct.crop && direct.slots.includes("adult") && !direct.linkTable,
    "644 ครอปใหม่จากรายละเอียดเปิดหน้าครอปตรง ไม่สลับไปหน้าจับคู่",
    JSON.stringify(direct),
  );
  const header = await ev(() => {
    const dlg = document.querySelector("[data-crop]")?.closest(".dlg");
    const hdr = dlg?.querySelector("h4");
    const row = hdr?.firstElementChild;
    const right = row?.lastElementChild;
    const line = right?.querySelector("span[aria-hidden]");
    const cr = dlg?.querySelector(".cropright");
    return {
      head: hdr?.innerText ?? "",
      lineLeft: line?.getBoundingClientRect().left,
      lineBottom: line?.getBoundingClientRect().bottom,
      cropRightLeft: cr?.getBoundingClientRect().left,
      cropRightTop: cr?.getBoundingClientRect().top,
      detailH: dlg?.querySelector("[data-crop-detail]")?.getBoundingClientRect().height,
      detailIcon: !!dlg?.querySelector("[data-crop-detail] svg"),
      icons: ["[data-new-image]", "[data-use]"].map((s) => !!dlg?.querySelector(s + " svg")),
    };
  });
  ok(
    header.head.includes(`ครอปรูปปกของ ${SAMPLE.cover}`) && header.head.includes(SAMPLE.name),
    "664 หัวหน้าครอปใช้ชื่อรูปและยังมีชื่อหนัง",
    header.head.slice(0, 80),
  );
  ok(
    header.lineLeft === header.cropRightLeft && Math.abs(header.lineBottom - header.cropRightTop) < 0.5,
    "666 เส้นแบ่งหัวครอปอยู่แนวเดียวกับคอลัมน์ขวาและต่อเนื่อง",
    JSON.stringify({
      lineLeft: header.lineLeft,
      cropRightLeft: header.cropRightLeft,
      lineBottom: header.lineBottom,
      cropRightTop: header.cropRightTop,
    }),
  );
  ok(Math.round(header.detailH) === 32, "665 ปุ่มครอปละเอียดสูงเท่าปุ่มอื่น", String(header.detailH));
  ok(
    header.detailIcon && header.icons.every(Boolean),
    "648 ปุ่มครอปละเอียด/เลือกรูปใหม่/ใช้ค่านี้มีไอคอนครบ",
    JSON.stringify({ detail: header.detailIcon, icons: header.icons }),
  );
  await ev(() => {
    window.__cropDlg = document.querySelector("[data-crop]")?.closest(".dlg");
    const b = [...document.querySelectorAll("[data-crop-orient] button")].find((x) => x.innerText.includes("ปกนอน"));
    if (b) b.click();
    return true;
  });
  await sleep(500);
  const sameDlg = await ev(() => {
    const d = document.querySelector("[data-crop]")?.closest(".dlg");
    return !!d && d === window.__cropDlg;
  });
  ok(sameDlg, "646 สลับปกตั้ง/ปกนอนแล้วหน้าครอปไม่ถูกโหลดใหม่");
  await ev(() => {
    const b = [...document.querySelectorAll("[data-crop-orient] button")].find((x) => x.innerText.includes("ปกตั้ง"));
    if (b) b.click();
    return true;
  });
  await sleep(500);
  await c.click("[data-crop-detail]");
  await sleep(900);
  const open = await ev(() => !!document.querySelector("[data-pxc]"));
  ok(open, "660 เปิดหน้าครอปละเอียดได้");
  if (open) {
    const single = await ev(() => ({
      dialogs: document.querySelectorAll(".dlg").length,
      nudges: [...document.querySelectorAll("[data-pxc-nudge]")].map((b) => Math.round(b.getBoundingClientRect().top)),
      detail: !!document.querySelector("[data-pxc]"),
    }));
    ok(single.detail && single.dialogs === 1, "656 657 หน้าครอปพิกเซลเปิดหน้าต่างเดียว ไม่ซ้อนทับ", JSON.stringify(single));
    ok(
      single.nudges.length === 8 && new Set(single.nudges).size === 1,
      "662.1 ปุ่มขยับ 8 ปุ่มอยู่แถวเดียว",
      JSON.stringify(single.nudges),
    );
    await c.click('[data-pxc-edge="left"]');
    const left0 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
    await c.click('[data-pxc-nudge="1"]');
    const left1 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
    await c.click(".pxc-resetbtn");
    const left2 = await ev(() => Number(document.querySelector("[data-pxc-val]")?.textContent));
    ok(left1 === left0 + 1 && left2 === left0, "662.29 ขยับขอบ +1 และคืนกรอบเดิมได้", `${left0} → ${left1} → ${left2}`);
    const z0 = await ev(() => document.querySelector("[data-pxc-hud]")?.innerText ?? "");
    const cv = await c.box("[data-pxc-canvas]");
    await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: cv.x, y: cv.y, deltaX: 0, deltaY: -120 });
    await sleep(250);
    const z1 = await ev(() => document.querySelector("[data-pxc-hud]")?.innerText ?? "");
    ok(z0 !== z1, "662.1 ล้อเมาส์ซูมหน้าครอปได้", `${z0} → ${z1}`);
    const h = await ev(() => {
      const d = document.querySelector("[data-pxc]");
      const v = d?.querySelector(".pxc-viewer")?.getBoundingClientRect();
      const p = d?.querySelector(".pxc-prev")?.getBoundingClientRect();
      const stat = d?.querySelector("[data-pxc-stat]");
      const z = [...d.querySelectorAll(".pxc-zrow button")].map((b) => ({
        w: b.getBoundingClientRect().width,
        h: b.getBoundingClientRect().height,
      }));
      const e = [...d.querySelectorAll(".pxc-edgebtns button")].map((b) => ({
        w: b.getBoundingClientRect().width,
        h: b.getBoundingClientRect().height,
      }));
      return {
        viewerBottom: v?.bottom,
        previewBottom: p?.bottom,
        stat: stat
          ? {
              text: stat.innerText,
              w: stat.clientWidth,
              sw: stat.scrollWidth,
              h: stat.clientHeight,
              sh: stat.scrollHeight,
            }
          : null,
        z,
        e,
      };
    });
    ok(
      Math.abs(h.viewerBottom - h.previewBottom) < 1,
      "662 ขอบล่างภาพหลักตรงกับภาพตัวอย่าง",
      `${h.viewerBottom} / ${h.previewBottom}`,
    );
    ok(
      h.stat && h.stat.sw <= h.stat.w + 1 && h.stat.sh <= h.stat.h + 1 && !h.stat.text.includes("\n"),
      "662 ข้อความขนาด/สัดส่วนอยู่แถวเดียว",
      h.stat?.text,
    );
    ok(
      h.z.length === 4 && h.z.every((x) => Math.round(x.w) === Math.round(h.z[0].w) && Math.round(x.h) === 32),
      "662 ปุ่มมุมมองภาพ 4 ปุ่มเท่ากัน",
      JSON.stringify(h.z),
    );
    ok(
      h.e.length === 4 && h.z.every((x) => Math.round(x.w) === Math.round(h.e[0].w)),
      "662 ปุ่มมุมมองภาพเท่ากับปุ่มขอบ",
      `${h.z[0]?.w} / ${h.e[0]?.w}`,
    );
    await c.key("Escape");
    await sleep(300);
    await c.key("Escape");
    await sleep(300);
  }
  await closeAll();

  // ปิดแผงรายละเอียดแล้วตัวกรองนักแสดงต้องถูกล้าง
  await sleep(300);
  const before = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    return s?.querySelectorAll(".book").length ?? 0;
  });
  const chip = await ev(() => {
    const s = document.querySelector("[data-pageslot=adult]");
    const c = [...s.querySelectorAll("[data-jav-chip-act]")][0];
    if (!c) return false;
    c.click();
    return true;
  });
  if (chip) {
    await sleep(400);
    const afterFilter = await ev(
      () => document.querySelector("[data-pageslot=adult]")?.querySelectorAll(".book").length ?? 0,
    );
    await ev(() => document.querySelector("[data-pageslot=adult] [data-detailclose]")?.click());
    await sleep(400);
    const afterClose = await ev(
      () => document.querySelector("[data-pageslot=adult]")?.querySelectorAll(".book").length ?? 0,
    );
    ok(
      afterFilter === 1 && afterClose === before,
      "674 ปิดรายละเอียดแล้วตัวกรองถูกล้าง หนังกลับมาครบ",
      `${before} → ${afterFilter} → ${afterClose}`,
    );
  } else {
    ok(false, "674 หา chip นักแสดงไม่เจอ (ข้าม)");
  }
} catch (e) {
  console.log("FAILED", String(e));
  fail++;
} finally {
  await sample.restore();
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
  c.close();
  if (fail) process.exitCode = 1;
}
