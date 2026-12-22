// ข้อตรวจหน้าต่างเทียบของ check-jav-sites.mjs แยกจากไฟล์หลัก เนื้อเดิมไม่แก้ (BUGS ข้อ 1013)
export const cell = (f, s) => `[data-site-cell="${f}|${s}"]`;
/** ตำแหน่งกับความกว้างของสามปุ่มล่าง ใช้ดูว่าปุ่มไม่ขยับ */
export const btns = (E) =>
  E(() =>
    ["[data-site-refetch]", "[data-site-close]", "[data-site-save]"]
      .map((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        return [Math.round(r.x), Math.round(r.width)];
      })
      .join("|"),
  );

/** เปิดหน้าต่าง ปกทุกเว็บ ดูเต็มจอ เลือกค่า · คืนตำแหน่งปุ่มตอนเปิด */
export async function dialogCovers({ p, check, E, shot }) {
  await p.fill(".jcmp-bar input", "TEST001");
  await p.waitForTimeout(400);
  await p.click('[data-site-row="TEST-001"]');
  await p.waitForSelector("[data-site-dialog]");
  await p.waitForTimeout(300);
  const at0 = await btns(E);
  check(
    "เว็บที่ดึงไม่ได้บอกเหตุผลตอนชี้ กดไม่ได้",
    await E(() => {
      const h = document.querySelector('[data-site-head="Jav321"]');
      return h.title === "ตอบ 503" && h.innerText.includes("ดึงไม่ได้") && h.getAttribute("aria-disabled") === "true";
    }),
  );
  check(
    "ยังไม่เลือก ปุ่มบันทึกกดไม่ได้และบอกเหตุผล",
    await E(() => {
      const x = document.querySelector("[data-site-save]");
      return x.getAttribute("aria-disabled") === "true" && x.title.length > 5;
    }),
  );
  check(
    "แถวปก ขึ้นรูปของทุกเว็บที่มีปก เว็บที่ไม่มีเรื่องเป็นขีด",
    await E(() => {
      const td = (s) => document.querySelector(`[data-site-cover="${s}"]`),
        img = (s) => td(s).querySelector("img");
      return (
        ["FANZA", "libredmm", "r18.dev", "JavLibrary"].every((s) => img(s)?.getBoundingClientRect().height > 60) &&
        img("FANZA").naturalWidth === 2184 &&
        img("JavLibrary").naturalWidth === 700 &&
        td("Jav321").innerText === "—"
      );
    }),
  );
  const near = await E(() =>
    ["FANZA", "libredmm", "r18.dev", "JavLibrary"].map((s) => {
      const td = document.querySelector(`[data-site-cover="${s}"]`);
      return [td.innerText.replace(/\s+/g, " "), td.querySelector("[data-site-near]")?.title];
    }),
  );
  check(
    "ใต้ปกบอกว่าใกล้กับใบที่ใช้อยู่แค่ไหน ชี้แล้วบอกจำนวนบิต",
    JSON.stringify(near.map((x) => x[0])) ===
      JSON.stringify(["ใช้อยู่ 2184 × 1468", "ไฟล์เดียวกัน 2184 × 1468", "รูปเดียวกัน 97% 800 × 538", "คนละรูป 53% 700 × 471"]) &&
      near[3][1] === "ต่างจากปกของ FANZA 30 จาก 64 บิต (คนละรูป)",
    near,
  );
  const asks = await E(() => window.__covers);
  check("ปกที่ดึงไว้แล้วไม่โหลดซ้ำ ลิงก์เดียวกันโหลดครั้งเดียว", asks.length === 2 && !asks.some((u) => u.includes("/a/")), asks);
  const wide = () =>
    E(() => {
      const w = document.querySelector("[data-site-table]").parentElement;
      return w.scrollWidth - w.clientWidth;
    });
  check("จอ 1280 ตารางไม่ล้นข้าง", (await wide()) <= 0, await wide());
  await shot("2-หน้าต่างเทียบ-1280");
  // ดูเต็มจอ เลื่อนซ้ายขวาทุกเว็บ กดซ้ำต้องไม่ค้างใบเดิม (BUGS ข้อ 998.3)
  await p.click('[data-site-cover-open="r18.dev"]');
  await p.waitForSelector("[data-ivw-switch] .on");
  await p.waitForTimeout(700);
  await shot("2-ปกเต็มจอ");
  const seen = [];
  const now = async () => seen.push((await p.textContent("[data-ivw-switch] .on")).split(" ")[0]);
  await now();
  for (const k of ["ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowRight"]) {
    await p.keyboard.press(k);
    await p.waitForTimeout(450);
    await now();
  }
  check("กดปกดูเต็มจอ ลูกศรเลื่อนไปทีละเว็บ สุดแล้ววนรอบ", seen.join() === "r18.dev,libredmm,FANZA,JavLibrary,FANZA", seen);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(600);
  check("Esc ปิดเฉพาะรูปเต็มจอ หน้าต่างเทียบยังอยู่", !(await p.$("[data-ivw-switch]")) && !!(await p.$("[data-site-dialog]")));
  check(
    "หัวหน้าต่าง รหัสกับชื่อใช้ Roboto ใหญ่สองเท่า",
    await E(() =>
      [
        [".jcmp-top .jcode", "23px"],
        [".jcmp-top .jcmp-name", "30px"],
      ].every(([q, size]) => {
        const s = getComputedStyle(document.querySelector(q));
        return s.fontFamily.startsWith("Roboto") && s.fontSize === size;
      }),
    ),
  );
  await p.click(cell("studio", "JavLibrary"));
  await p.click(cell("titleEn", "JavLibrary"));
  check(
    "เลือกสองช่อง ปุ่มนับสอง ปุ่มทุกปุ่มอยู่ที่เดิม",
    (await E(() => document.querySelector("[data-site-save]").textContent.includes("(2)"))) && (await btns(E)) === at0,
    [at0, await btns(E)],
  );
  await p.click(cell("titleEn", "r18.dev"));
  check("กดเว็บเดิมที่ใช้อยู่ คืนค่าเดิม", await E(() => document.querySelector("[data-site-save]").textContent.includes("(1)")));
  await p.mouse.click(8, 400);
  check("เลือกค้างอยู่ กดข้างนอกไม่ปิด", !!(await p.$("[data-site-dialog]")));
  return at0;
}

/** หน้าเว็บที่เก็บไว้ ลิงก์ รูปในข้อมูลของเว็บ */
export async function dialogPages({ p, check, E, shot, outside }) {
  await p.click('[data-site-head="JavLibrary"]');
  await p.waitForSelector('[data-site-page="JavLibrary"][data-ready]');
  await p.waitForTimeout(300);
  await shot("2-หน้าเว็บที่เก็บไว้");
  const fr = await E(() => {
    const f = document.querySelector("iframe.jcmp-frame");
    return { box: f.getAttribute("sandbox"), html: f.srcdoc, w: f.getBoundingClientRect().width };
  });
  check(
    "หน้าเว็บที่เก็บไว้ เหลือเฉพาะข้อมูลเรื่อง ไม่มีโฆษณา",
    fr.html.includes("Test Hanako") && fr.html.includes("TEST-001") && !fr.html.includes("โฆษณา") && fr.w > 400,
  );
  check(
    "ไม่มีสคริปต์ ลิงก์ รูป และกรอบปิดทุกสิทธิ์",
    fr.box === "" && !/<script|<img|<iframe|<link|href=|src=|onclick/i.test(fr.html),
  );
  check("ไม่ออกเน็ตเลย", outside.length === 0, outside);
  await p.click("[data-site-external]");
  await p.click('[data-site-head="FANZA"]');
  await p.waitForSelector('[data-site-page="FANZA"][data-ready]');
  await p.click("[data-site-external]");
  await p.waitForTimeout(200);
  const opened = await E(() =>
    window.__log
      .splice(0)
      .filter((x) => x[0] === "open")
      .map((x) => x[1]),
  );
  check(
    "เปิดเว็บจริงไปหน้าของเรื่องนั้นในเบราว์เซอร์ของเครื่อง",
    opened.join() === "https://x.test/TEST-001,https://video.dmm.co.jp/av/content/?id=ab00001",
    opened,
  );
  await p.click('[data-site-head="r18.dev"]');
  await p.waitForSelector("[data-site-json]");
  check(
    "เว็บที่ส่งเป็นรายการข้อมูล แสดงชื่อช่องกับค่า ช่องว่างไม่ขึ้น",
    await E(() => {
      const t = document.querySelector("[data-site-json]").innerText;
      return t.includes("ab00001") && t.includes("花子1") && !t.includes("blank");
    }),
  );
  // ลิงก์กดได้ ลิงก์รูปขึ้นเป็นรูป (BUGS ข้อ 999.1 999.2)
  await p.click('[data-site-link="https://x.test/v/ab00001.mp4"]');
  await p.waitForTimeout(150);
  const links = await E(() =>
    window.__log
      .splice(0)
      .filter((x) => x[0] === "open")
      .map((x) => x[1]),
  );
  check("ลิงก์ในข้อมูลกดแล้วเปิดในเบราว์เซอร์ของเครื่อง", links.join() === "https://x.test/v/ab00001.mp4", links);
  await E(async () => {
    const x = document.querySelector("[data-site-json]");
    for (let y = 0; y <= x.scrollHeight; y += 200) {
      x.scrollTop = y;
      await new Promise((r) => setTimeout(r, 120));
    }
  });
  await p.waitForFunction(() => !document.querySelector("[data-site-pic][aria-busy]"));
  await p.waitForTimeout(200);
  await shot("2-รูปในข้อมูลเว็บ");
  const pics = await E(() => {
    const x = document.querySelector("[data-site-json]");
    return {
      img: [...x.querySelectorAll("[data-site-pic] img")].filter((i) => i.naturalWidth).length,
      sets: [...x.querySelectorAll(".jcmp-pics")].map((i) => i.children.length),
      over: x.scrollWidth - x.clientWidth,
      bad: x.querySelector("[data-site-pic].bad")?.title,
    };
  });
  check(
    "ลิงก์รูปขึ้นเป็นรูปครบ รูปใหญ่กับรูปเล็กแยกชุด ไม่ล้นข้าง โหลดไม่ได้บอกเหตุผล",
    pics.img === 25 && pics.sets.join() === "12,12" && pics.over <= 0 && pics.bad?.includes("404"),
    pics,
  );
  await E(() =>
    document.querySelector('[data-site-pic="https://x.test/g/2-full.jpg"]').scrollIntoView({ block: "center" }),
  );
  await p.click('[data-site-pic="https://x.test/g/2-full.jpg"]');
  await p.waitForSelector("[data-ivw-switch]");
  await p.waitForTimeout(600);
  const at = async () => (await p.textContent("[data-ivw-switch]")).trim();
  const steps = [await at()];
  for (const k of ["ArrowRight", "ArrowRight", "ArrowLeft"]) {
    await p.keyboard.press(k);
    await p.waitForTimeout(450);
    steps.push(await at());
  }
  check("กดรูปในข้อมูลดูเต็มจอ เลื่อนทีละรูปบอกลำดับ", steps.join() === "3 / 25,4 / 25,5 / 25,4 / 25", steps);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(600);
  await p.click('[data-site-head="r18.dev"]');
  check("กดชื่อเว็บซ้ำ กลับเป็นตารางเต็ม", !(await p.$("[data-site-page]")));
}
