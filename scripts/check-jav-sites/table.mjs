// ข้อตรวจตารางรวมของ check-jav-sites.mjs แยกจากไฟล์หลัก เนื้อเดิมไม่แก้ (BUGS ข้อ 1013)
/** หน้าตา แถบเครื่องมือ ฟอนต์ ปุ่มเปิดโฟลเดอร์ */
export async function tableLook({ p, check, E, keep }) {
  check(
    "นับเรื่องตามตัวกรองถูก",
    JSON.stringify([await keep("all"), await keep("diff"), await keep("nofanza"), await keep("nobook")]) ===
      "[80,6,1,1]",
  );
  check(
    "หน้าไม่ล้น ตารางเลื่อนในตัวเอง",
    await E(() => {
      const s = document.querySelector("[data-settingsscroll]"),
        w = document.querySelector("[data-sites-table]");
      return s.scrollHeight <= s.clientHeight && w.scrollWidth <= w.clientWidth && w.scrollHeight > w.clientHeight;
    }),
  );
  check(
    "ภาพรวมบอกเว็บที่ใช้อยู่ ชื่ออังกฤษมาจาก r18.dev",
    (await E(() =>
      [...document.querySelectorAll('[data-site-row="TEST-001"] .jcmp-c')]
        .map((x) => x.textContent)
        .slice(0, 3)
        .join(),
    )) === "FANZA,r18.dev,FANZA",
  );
  check(
    "รหัสกับชื่อนักแสดงในตารางใช้ Roboto",
    await E(() =>
      ["[data-site-row] .jcode", "[data-site-row] .jcmp-name"].every((q) => {
        const x = document.querySelector(q);
        return !!x && getComputedStyle(x).fontFamily.startsWith("Roboto");
      }),
    ),
  );
  await p.click("[data-site-open-dir]");
  await p.waitForTimeout(200);
  const dir = await E(() => window.__log.splice(0));
  check("ปุ่มเปิดโฟลเดอร์ เปิดที่เก็บข้อมูลแยกเว็บ", dir.length === 1 && dir[0][0] === "open-dir", dir);
  // แถบช่องข้อมูล ตัวกรอง ช่องค้นหา สูงเท่ากัน จอใหญ่อยู่แถวเดียวกัน จอเล็กไม่ล้น (BUGS ข้อ 1013)
  const bars = () =>
    E(() =>
      [".jcmp-views", ".jcmp-bar .tabs", ".jcmp-bar .search"].map((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        return [Math.round(r.top), Math.round(r.height), Math.round(r.right)];
      }),
    );
  const small = await bars();
  await p.setViewportSize({ width: 2560, height: 1392 });
  await p.waitForTimeout(300);
  const large = await bars();
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(300);
  check(
    "แถบกับช่องค้นหาสูงเท่ากัน จอ 2K อยู่แถวเดียวกัน จอ 1280 ไม่ล้น",
    [...small, ...large].every((r) => r[1] === small[0][1]) &&
      large.every((r) => r[0] === large[0][0]) &&
      small.every((r) => r[2] <= 1280),
    { small, large },
  );
  // แถบกว้างคงที่ กดปุ่มไหนหรือจำนวนเปลี่ยนก็ไม่ขยับ (BUGS ข้อ 1010) · เส้นแบ่งขึ้นเฉพาะตอนอยู่แถวเดียวกัน (BUGS ข้อ 1011)
  const chips = () =>
    E(() =>
      [...document.querySelectorAll(".jcmp-tools .tabchip")]
        .map((x) => Math.round(x.getBoundingClientRect().left * 10))
        .join(),
    );
  const spot = await chips();
  const moved = [];
  for (const q of [
    '[data-site-view="studio"]',
    '[data-site-keep="nobook"]',
    '[data-site-keep="empty"]',
    '[data-site-view="actresses"]',
  ]) {
    await p.click(q);
    await p.waitForTimeout(120);
    if ((await chips()) !== spot) moved.push(q);
  }
  await p.click('[data-site-view="all"]');
  await p.click('[data-site-keep="all"]');
  await p.waitForTimeout(200);
  check("แถบกว้างคงที่ กดแล้วปุ่มทุกปุ่มอยู่ที่เดิม", moved.length === 0, moved);
  const line = () => E(() => getComputedStyle(document.querySelector(".jcmp-bar")).borderLeftWidth);
  const thin = await line();
  await p.setViewportSize({ width: 2560, height: 1392 });
  await p.waitForTimeout(300);
  const thick = await line();
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(300);
  check("เส้นแบ่งสองแถบ จอใหญ่มี จอเล็กที่ตกแถวไม่มี", thin === "0px" && thick === "1px", [thin, thick]);
  // ชื่อเว็บยาวสุดที่ตัวดึงรู้จัก ในช่องแคบสุดตอนกางเมนูซ้ายที่ 1280 · ตัดในช่อง ชี้แล้วเห็นชื่อเต็ม
  check(
    "ชื่อเว็บยาวไม่ล้นช่องภาพรวม",
    await E(() => {
      const x = document.querySelector(".jcmp-c"),
        was = x.textContent;
      x.textContent = "AVEntertainment";
      const long = x.scrollWidth > x.clientWidth,
        cut = getComputedStyle(x).overflowX === "hidden";
      x.textContent = was;
      return long && cut && x.title === was;
    }),
  );
}

/** กรอง ค้นหา เลื่อน เรียง เว็บอื่น กล่องอธิบายสี csv */
export async function tableFind({ p, check, E, codes }) {
  await p.click('[data-site-keep="diff"]');
  await p.waitForTimeout(200);
  check(
    "กรองไม่ตรงกัน เหลือเรื่องที่เว็บให้คนละคนกับค่ายคนละชื่อ",
    (await codes()).join() === "TEST-005,TEST-025,TEST-030,TEST-032,TEST-033,TEST-034",
    await codes(),
  );
  const studio25 = '[data-site-row="TEST-025"] td:nth-child(6)';
  check("ค่าที่แก้เองไม่ตรงกับเว็บไหน ขึ้นว่าแก้เอง", (await p.textContent(studio25)) === "แก้เอง", await p.textContent(studio25));
  await p.click('[data-site-keep="all"]');
  await p.fill(".jcmp-bar input", "花子 77".replace(" ", ""));
  await p.waitForTimeout(400);
  check("ค้นชื่อนักแสดงภาษาญี่ปุ่นเจอ", (await codes()).join() === "TEST-077", await codes());
  await p.fill(".jcmp-bar input", "ไม่มีแน่นอน");
  await p.waitForTimeout(400);
  check("ค้นไม่เจอบอกว่าไม่มี", await E(() => document.querySelector(".jcmp-nopage")?.innerText.includes("ไม่มีเรื่อง")));
  await p.fill(".jcmp-bar input", "");
  await p.waitForTimeout(400);
  for (const view of ["all", "actresses"]) {
    await p.click(`[data-site-view="${view}"]`);
    await p.waitForTimeout(300);
    await p.mouse.move(800, 500);
    await E(() => {
      const w = document.querySelector("[data-sites-table]");
      window.__blank = 0;
      window.__go = true;
      const f = () => {
        const b = w.getBoundingClientRect();
        if (
          [...w.querySelectorAll("tr[data-far]")].some((r) => {
            const c = r.getBoundingClientRect();
            return c.bottom > b.top + 40 && c.top < b.bottom;
          })
        )
          window.__blank++;
        if (window.__go) requestAnimationFrame(f);
      };
      f();
    });
    for (let i = 0; i < 24; i++) {
      await p.mouse.wheel(0, 240);
      await p.waitForTimeout(14);
    }
    await p.waitForTimeout(200);
    const r = await E(() => {
      window.__go = false;
      return [window.__blank, document.querySelector("[data-sites-table]").scrollTop];
    });
    check(`เลื่อนด้วยล้อเมาส์ไม่มีแถวว่าง (${view})`, r[0] === 0 && r[1] > 500, r);
  }
  await p.click('[data-site-sort="code"]');
  await p.waitForTimeout(250);
  check(
    "กดหัวรหัสซ้ำ เรียงกลับ และเลื่อนกลับแถวแรก",
    (await codes())[0] === "TEST-080" && (await E(() => document.querySelector("[data-sites-table]").scrollTop)) === 0,
  );
  await p.click('[data-site-view="titleOrig"]');
  await p.click('[data-site-sort="FANZA"]');
  await p.waitForTimeout(250);
  const top = (await codes())[0];
  await E(() => document.querySelector("[data-sites-table]").scrollTo(0, 1e6));
  await p.waitForTimeout(400);
  check(
    "เรียงตามเว็บ เรื่องที่เว็บนั้นไม่มีไปอยู่ท้าย",
    top === "TEST-001" && (await codes()).slice(-2).join() === "TEST-010,TEST-015",
    [top, (await codes()).slice(-2)],
  );
  await p.fill(".jcmp-bar input", "TEST-020");
  await p.waitForTimeout(400);
  check(
    "เว็บนอกห้าเว็บหลักขึ้นคอลัมน์เว็บอื่น บอกชื่อเว็บกับค่า",
    await E(() => {
      const t = document.querySelector("[data-sites-table]"),
        td = t.querySelector('[data-site-row="TEST-020"]').lastElementChild.innerText;
      return (
        t.querySelector("thead th:last-child").innerText === "เว็บอื่น" && td.includes("MGStage") && td.includes("題名20")
      );
    }),
  );
  await p.fill(".jcmp-bar input", "");
  await p.click(".jcmp-leg button");
  await p.waitForTimeout(300);
  check(
    "กล่องอธิบายสีเปิดได้ ไม่ล้นจอ",
    await E(() => {
      const x = document.querySelector(".infotip"),
        r = x?.getBoundingClientRect();
      return (
        !!r &&
        x.innerText.includes("7 วัน") &&
        r.left >= 0 &&
        r.top >= 0 &&
        r.right <= innerWidth &&
        r.bottom <= innerHeight
      );
    }),
  );
  await p.keyboard.press("Escape");
  await E(() => (window.__pickNext = "D:\\x.csv"));
  await p.click("[data-site-csv]");
  await p.waitForTimeout(400);
  check("csv มีครบทุกเรื่องบวกหัว", (await E(() => window.__csv?.split("\r\n").length)) === 81);
}
