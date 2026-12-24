// step-3 · ส่วนหนึ่งของ check-line-stats-ui.mjs เนื้อในวงวนบรรทัด 637 ถึง 797 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกทุกช่วงตามลำดับในวงวนเดิม ชื่อที่ใช้ร่วมกันส่งผ่านกล่อง ctx · ผลเหมือนตอนอยู่ไฟล์เดียว

export async function step3(ctx) {
  const { DARK, ROOT, URL, W, check, join, open, openPop, p, r, readFileSync, tag } = ctx;
  // BUGS ข้อ 204.4 กล่องตัวเลขทุกตำแหน่งกว้างเท่ากัน บรรทัดชื่องานสูงสองบรรทัดพอดี
  const tips = [];
  for (const f of [0.3, 0.42, 0.55, 0.7]) {
    await p.mouse.move(r.x + r.width * f, r.y + 10);
    await p.waitForTimeout(120);
    tips.push(
      await p.evaluate(() => {
        const t = document.querySelector("[data-lines-tip]"),
          s = t?.querySelector(".lst-tip-s");
        if (!s) return null;
        const lh = parseFloat(getComputedStyle(s).lineHeight);
        return [
          Math.round(t.getBoundingClientRect().width),
          Math.round(s.getBoundingClientRect().height),
          Math.round(lh * 2),
        ];
      }),
    );
  }
  check(
    `${tag} 204.4 กล่องตัวเลขสี่ตำแหน่งกว้าง 280 เท่ากัน บรรทัดชื่องานสูงสองบรรทัดเท่ากันทุกกล่อง`,
    tips.every((t) => t && t[0] === 280 && Math.abs(t[1] - t[2]) <= 1) && new Set(tips.map((t) => t?.[1])).size === 1,
    JSON.stringify(tips),
  );
  await p.mouse.move(0, 0);

  // จำตัวกรองข้ามการโหลดหน้าใหม่ แล้วคืนค่าตั้งต้น
  await p.goto(URL);
  await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
  await p.waitForTimeout(2200);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
      .click(),
  );
  await p.click("[data-setnav=lines]");
  await p.waitForTimeout(300);
  await openPop();
  const kept = await p.evaluate(() => ({
    live: document.querySelector(".seg button.on")?.textContent,
    stack: [...document.querySelectorAll(".seg button.on")].map((b) => b.textContent).join(),
  }));
  check(
    `${tag} จำตัวกรองกับแบบกราฟไว้ในเครื่องหลังโหลดหน้าใหม่`,
    kept.stack.includes("ใช้งานจริง") && kept.stack.includes("ชนิดบรรทัด"),
    JSON.stringify(kept),
  );

  // โทนกลางคืน สีกลุ่มเป็นชุดพื้นมืด ตัวแปลงโทนไม่เปลี่ยนสี (data-keepcolor)
  if (W === 1280) {
    await open("night");
    const fills = await p.evaluate(() =>
      [...document.querySelectorAll("[data-lines-area]")].map((a) => a.getAttribute("fill")),
    );
    check(
      `${tag} โทนกลางคืน สีกลุ่มในกราฟเป็นชุดพื้นมืด ไม่ถูกตัวแปลงโทนเปลี่ยน`,
      JSON.stringify(fills) === JSON.stringify(DARK),
      fills.join(" "),
    );
    await p.evaluate(() => window.__applyTone("quartz"));
  }
  // หน้าต่างข้อความไว้คัดลอก (BUGS ข้อ 166) ข้อความตรงกับตัวเลขในไฟล์ข้อมูล ติ๊กแล้วเปลี่ยนทันที คัดลอกได้ข้อความเดียวกับที่เห็น
  await open();
  await p.evaluate(() => {
    try {
      localStorage.removeItem("lines-copy");
    } catch {
      /* */
    }
    window.__shelfClipOut = [];
  });
  await p.click("[data-lines-copy]");
  await p.waitForSelector("[data-lines-copytext]");
  const d = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
  const fmt = (x) => x.toLocaleString("en-US");
  const allN = Object.values(d.now.n).reduce((t, c) => t + c[0] + c[1] + c[2], 0),
    allF = Object.values(d.now.n).reduce((t, c) => t + c[3], 0);
  const liveIds = d.groups.filter((g) => g.live && g.code).map((g) => g.id),
    liveN = liveIds.reduce((t, id) => t + (d.now.n[id] ? d.now.n[id][0] + d.now.n[id][1] + d.now.n[id][2] : 0), 0);
  const txt = () => p.evaluate(() => document.querySelector("[data-lines-copytext]").textContent);
  const t0 = await txt();
  const vCount = d.points.filter((q) => q.vm).length + 1;
  const vLines = t0.split("\n").filter((l) => /^\d+\.\d+[\d.]* \(/.test(l)).length;
  check(
    `${tag} 166 กดคัดลอกเป็นข้อความ เปิดหน้าต่างข้อความ ยอดรวม ${fmt(allN)} บรรทัด ${fmt(allF)} ไฟล์ กับตัวโปรแกรมจริง ${fmt(liveN)} ตรงไฟล์ข้อมูล`,
    t0.includes(`รวมทั้งโปรเจกต์ ${fmt(allN)} บรรทัด ใน ${fmt(allF)} ไฟล์`) &&
      t0.includes(`ตัวโปรแกรมจริง ${fmt(liveN)} บรรทัด`),
    t0.slice(0, 200),
  );
  check(
    `${tag} 166 ทุกรุ่นครบ ${vCount} แถว (รวมรุ่นเริ่มโปรเจกต์) และมีจำนวน commit ${d.points.length}`,
    vLines === vCount && t0.includes(`ทั้งหมด ${fmt(d.points.length)} commit`),
    `${vLines} แถว`,
  );
  check(`${tag} 166 ข้อความไม่มีจุดกลางคั่นวลี`, !t0.includes("·"), "");
  await p.click("[data-lines-pick=versions]");
  await p.click("[data-lines-pick=dev]");
  await p.waitForTimeout(100);
  const t1 = await txt();
  check(
    `${tag} 166 ติ๊กทุกรุ่นกับงานเบื้องหลังออก ข้อความสองส่วนนั้นหายทันที ส่วนอื่นยังอยู่`,
    !t1.includes("ในแต่ละรุ่น") && !t1.includes("ไม่ได้ติดไปกับตัวโปรแกรม") && t1.includes("รวมทั้งโปรเจกต์"),
    t1.slice(-160),
  );
  await p.click("[data-lines-pick=growth]");
  await p.click("[data-lines-pick=versions]");
  await p.waitForTimeout(100);
  check(
    `${tag} 166 ติ๊กเพิ่มจากรุ่นก่อน แถวรุ่นบอกจำนวนที่เพิ่ม`,
    (await txt()).split("\n").some((l) => / เพิ่ม [\d,-]+/.test(l)),
    "",
  );
  await p.click("[data-lines-copy-ok]");
  await p.waitForTimeout(200);
  const clip = await p.evaluate(() => window.__shelfClipOut.slice(-1)[0] ?? "");
  check(
    `${tag} 166 กดคัดลอกข้อความ ได้ข้อความเดียวกับที่เห็นในหน้าต่าง`,
    clip === (await txt()) && clip.length > 100,
    String(clip.length),
  );
  const geo = await p.evaluate(() => {
    const b = document.querySelector("[data-lines-copytext]");
    const dlg = b.closest("[role=dialog]");
    const r = dlg.getBoundingClientRect();
    return {
      hs: b.scrollWidth > b.clientWidth + 1,
      inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      picks: [...document.querySelectorAll("[data-lines-pick]")].map((x) => x.getBoundingClientRect().height),
    };
  });
  check(
    `${tag} 166 หน้าต่างอยู่ในจอทั้งบาน ข้อความไม่มีแถบเลื่อนแนวนอน ช่องติ๊กสูงเท่ากัน`,
    geo.inside && !geo.hs && new Set(geo.picks.map(Math.round)).size === 1,
    JSON.stringify(geo),
  );
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/166-${tag}.png` });
  const remembered = await p.evaluate(() => localStorage.getItem("lines-copy") ?? "");
  check(
    `${tag} 166 ที่ติ๊กไว้จำในเครื่อง`,
    remembered.includes('"dev":false') && remembered.includes('"growth":true'),
    remembered,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
  check(`${tag} 166 กด Esc ปิดหน้าต่าง`, await p.evaluate(() => !document.querySelector("[data-lines-copytext]")), "");
  await p.evaluate(() => {
    try {
      localStorage.removeItem("lines-copy");
    } catch {
      /* */
    }
  });
  await p.evaluate(() => {
    try {
      localStorage.removeItem("lines-filter3");
    } catch {
      /* */
    }
  });
  await p.close();
}
