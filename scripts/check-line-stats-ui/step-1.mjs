// step-1 · ส่วนหนึ่งของ check-line-stats-ui.mjs เนื้อในวงวนบรรทัด 46 ถึง 337 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกทุกช่วงตามลำดับในวงวนเดิม ชื่อที่ใช้ร่วมกันส่งผ่านกล่อง ctx · ผลเหมือนตอนอยู่ไฟล์เดียว

export async function step1(ctx) {
  const { H, ROOT, URL, W, b, check, join, n, readFileSync } = ctx;
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const open = async (tone) => {
    await p.goto(URL);
    await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
    await p.waitForTimeout(2200);
    await p.evaluate(() => {
      try {
        localStorage.removeItem("lines-filter3");
        localStorage.removeItem("lines-side");
      } catch {
        /* */
      }
    });
    if (tone) await p.evaluate((t) => window.__applyTone(t), tone);
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        .click(),
    );
    await p.waitForSelector("[data-setnav=lines]");
    await p.click("[data-setnav=lines]");
    await p.waitForSelector("[data-lines-chart] > svg");
    await p.waitForTimeout(300);
  };
  await open();
  const tag = `${W}×${H}`;
  const st = await p.evaluate(() => {
    const card = document.querySelector("[data-setcard=lines]");
    const now = document.querySelector("[data-lines-row=now]"),
      cells = now ? [...now.cells].map((c) => c.innerText) : [];
    return {
      inAbout: [...document.querySelectorAll(".setnav-g")]
        .find((g) => g.querySelector("[data-setnav=lines]"))
        ?.querySelector(".setnav-t")?.textContent,
      visible: card && !card.hidden,
      total: document.querySelector("[data-lines-total] .lst-count")?.dataset.v,
      since: document.querySelector("[data-lines-since] .lst-count")?.dataset.v,
      rowTotal: cells[2],
      rowDelta: cells[3],
      rows: document.querySelectorAll("[data-lines-table] tbody tr").length,
      marks: document.querySelectorAll("[data-lines-mark]").length,
      areas: document.querySelectorAll("[data-lines-area]").length,
      overflow: card.scrollWidth - card.clientWidth,
      descLines: Math.round(
        card.querySelector("[data-lines-desc]").getBoundingClientRect().height /
          parseFloat(getComputedStyle(card.querySelector("[data-lines-desc]")).lineHeight),
      ),
      tiles: [...document.querySelectorAll(".lst-tile")]
        .filter((t) => t.getClientRects().length)
        .map((t) => Math.round(t.getBoundingClientRect().height)),
      dots: (card.innerText.match(/·/g) ?? []).length,
      chips: [...document.querySelectorAll(".lst-chip")].map((c) => {
        const r = c.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      }),
      labels: [...document.querySelectorAll(".lst-mlab")].map((t) => {
        const r = t.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      }),
    };
  });
  const hit = (a, c) => a[0] < c[2] - 0.5 && c[0] < a[2] - 0.5 && a[1] < c[3] - 0.5 && c[1] < a[3] - 0.5;
  const pairs = (L) => L.some((a, i) => L.slice(i + 1).some((c) => hit(a, c)));
  check(
    `${tag} หัวข้อบรรทัดโค้ดอยู่กลุ่มเกี่ยวกับ เปิดแล้วเห็นการ์ด กราฟ ไม่มีข้อผิดพลาดในหน้า`,
    st.inAbout === "เกี่ยวกับ" && st.visible && st.areas === 13 && !errs.length,
    errs.join(" | "),
  );
  check(
    `${tag} ตัวเลขสรุปตรงกับแถว ตอนนี้ ในตาราง`,
    n(st.total) === n(st.rowTotal) && n(st.since) === n(st.rowDelta) && n(st.total) > 50000,
    `${st.total} ${st.rowTotal} ${st.since} ${st.rowDelta}`,
  );
  check(
    `${tag} ตารางมีแถวตอนนี้ ทุกรุ่น และ commit แรก หมุดรุ่นครบในกราฟ`,
    st.rows >= 15 && st.marks >= 13,
    `${st.rows} แถว ${st.marks} หมุด`,
  );
  check(
    `${tag} ไม่ล้นแนวนอน ปุ่มกรองไม่ซ้อนกัน ป้ายรุ่นไม่ซ้อนกัน ตัวเลขสามช่องสูงเท่ากัน`,
    st.overflow <= 0 && !pairs(st.chips) && !pairs(st.labels) && new Set(st.tiles).size === 1,
    JSON.stringify({ o: st.overflow, t: st.tiles }),
  );
  // 481 รุ่นเด่น 0.13.10 กับหลักไมล์ตัวโปรแกรมครบแสนบรรทัด (นับเฉพาะ Code ของตัวโปรแกรมจริง ได้ดาวทุกหนึ่งแสน BUGS ข้อ 1179)
  const js481 = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
  const live481 = js481.groups.filter((g) => g.live && g.code).map((g) => g.id);
  const exp481 = js481.points.findIndex((q) => live481.reduce((a, g) => a + (q.n[g]?.[0] ?? 0), 0) >= 100000);
  const hot = await p.evaluate(() => {
    const ln = document.querySelector("[data-lines-mark='0.13.10']"),
      lb = document.querySelector(".lst-mlab.hot"),
      cs = ln && getComputedStyle(ln);
    const other = document.querySelector(".lst-mark:not(.hot)"),
      oc = other && getComputedStyle(other);
    const ms = document.querySelector("[data-lines-milestone='100000']"),
      mt = ms?.querySelector("text"),
      md = ms?.querySelector("circle");
    const svg = document.querySelector("[data-lines-chart] > svg").getBoundingClientRect(),
      r = mt?.getBoundingClientRect();
    const box = (e) => {
      const q = e.getBoundingClientRect();
      return [q.left, q.top, q.right, q.bottom];
    };
    return {
      hotN: document.querySelectorAll("[data-lines-hot]").length,
      isHot: !!ln?.classList.contains("hot"),
      dash: cs?.strokeDasharray,
      sw: parseFloat(cs?.strokeWidth ?? "0"),
      op: cs?.opacity,
      stroke: cs?.stroke,
      otherStroke: oc?.stroke,
      otherSw: parseFloat(oc?.strokeWidth ?? "0"),
      lab: lb?.textContent,
      labW: lb && getComputedStyle(lb).fontWeight,
      ms: !!ms,
      msI: Number(ms?.dataset.linesMilestoneI ?? -1),
      msText: mt?.textContent ?? "",
      dot: !!md,
      inSvg: !!r && r.left >= svg.left && r.right <= svg.right && r.top >= svg.top && r.bottom <= svg.bottom,
      mbox: mt ? box(mt) : null,
      labs: [...document.querySelectorAll(".lst-mlab")].map(box),
    };
  });
  check(
    `${tag} 481 รุ่น 0.13.10 เส้นทึบหนา 2 สีต่างจากเส้นรุ่นอื่น เลขรุ่นตัวหนาขึ้นแถวบน มีรุ่นเด่นรุ่นเดียว`,
    hot.hotN === 1 &&
      hot.isHot &&
      (hot.dash === "none" || !hot.dash) &&
      hot.sw === 2 &&
      hot.op === "1" &&
      hot.stroke !== hot.otherStroke &&
      hot.otherSw === 1 &&
      hot.lab === "0.13.10" &&
      Number(hot.labW) >= 800,
    JSON.stringify(hot),
  );
  check(
    `${tag} 481 ป้ายตัวโปรแกรมครบแสนบรรทัดอยู่ commit แรกที่กลุ่มตัวโปรแกรมถึงแสน (${js481.points[exp481]?.h}) มีจุดทอง อยู่ในกรอบกราฟ ไม่ทับเลขรุ่น`,
    exp481 > 0 &&
      hot.ms &&
      hot.msI === exp481 &&
      hot.msText === "★ ตัวโปรแกรมครบ 1 แสนบรรทัด" &&
      hot.dot &&
      hot.inSvg &&
      !hot.labs.some((l) => hit(l, hot.mbox)),
    JSON.stringify({ exp481, ...hot, labs: hot.labs.length }),
  );
  check(
    `${tag} คำอธิบายใต้หัวข้ออยู่บรรทัดเดียว และไม่มีจุดกลางในข้อความ`,
    st.descLines === 1 && st.dots === 0,
    `${st.descLines} บรรทัด จุดกลาง ${st.dots}`,
  );

  Object.assign(ctx, { st, pairs, open, p, tag });
}
