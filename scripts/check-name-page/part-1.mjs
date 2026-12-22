// ชื่อบนแถบชื่อกับเมนูซ้าย และการ์ดอธิบายชื่อ · แยกจาก check-name-page.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
export async function nameCard(p, check, w, h) {
  const brand = await p.evaluate(() => ({
    nav: document.querySelector(".brand .navtxt")?.textContent,
    ttl: document.querySelector(".ttl-text")?.firstChild?.textContent,
  }));
  check(
    `${w}x${h} ชื่อบนเมนูซ้ายกับแถบชื่อเป็น Medikammer`,
    brand.nav === "Medikammer" && brand.ttl === "Medikammer",
    JSON.stringify(brand),
  );
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
      ?.click(),
  );
  await p.waitForSelector("[data-setnav=name]", { state: "attached" });
  const navLabel = await p.textContent("[data-setnav=name]");
  check(`${w}x${h} หัวข้อชื่อ Medikammer อยู่ในเมนูหัวข้อ`, (navLabel ?? "").includes("ชื่อ Medikammer"), navLabel ?? "");
  await p.evaluate(() => document.querySelector("[data-setnav=name]")?.click());
  await p.waitForSelector("[data-setcard=name]:not([hidden])", { state: "attached" });
  const r = await p.evaluate(() => {
    const card = document.querySelector("[data-setcard=name]");
    const txt = card?.innerText ?? "";
    const over = [...card.querySelectorAll("*")].filter(
      (e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible",
    ).length;
    const cb = card.getBoundingClientRect();
    const out = [...card.querySelectorAll(".nm-part,.nm-hero")].filter((e) => {
      const b = e.getBoundingClientRect();
      return b.right > cb.right + 1 || b.left < cb.left - 1;
    }).length;
    // คำว่าชั้นหนังต้องอยู่บรรทัดเดียว ทุกที่ที่ผูกไว้ (Range วัดว่ามีกรอบบรรทัดเดียว)
    let split = 0;
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const s = n.textContent ?? "";
      for (const word of ["ชั้น⁠หนัง", "จุด⁠สุด⁠ยอด"])
        for (let i = s.indexOf(word); i >= 0; i = s.indexOf(word, i + 1)) {
          const rg = document.createRange();
          rg.setStart(n, i);
          rg.setEnd(n, i + word.length);
          const tops = new Set([...rg.getClientRects()].map((x) => Math.round(x.top)));
          if (tops.size > 1) split++;
        }
    }
    return {
      hero: card.querySelector(".nm-word")?.textContent,
      say: card.querySelector("[data-name-say]")?.textContent,
      parts: card.querySelectorAll("[data-name-part]").length,
      eggs: [...card.querySelectorAll("[data-name-egg]")].map((e) => e.getAttribute("data-name-egg")),
      dot: txt.includes("·"),
      over,
      out,
      split,
      bound: (card.innerHTML.match(/ชั้น⁠หนัง|จุด⁠สุด⁠ยอด/g) ?? []).length,
      // เรื่องเพศคืนครบตามข้อ 300.1 Kama แคม หนังผู้ใหญ่
      sex: ["Kama Sutra", "กาม", "แคม", "cumming", "หนังผู้ใหญ่"].filter((w) => !txt.includes(w)),
      medikament: txt.includes("Medikament"),
      ask: !!card.querySelector("[data-name-ask]"),
      // ข้อความในการ์ดไม่กระจายเต็มบรรทัด (คำอังกฤษยาวทำช่องไฟไทยยืด เจอ 7 ธ.ค. 2569)
      // การ์ดความหมายกับอีสเตอร์เอ้กกว้างเท่ากันสองคอลัมน์ (BUGS ข้อ 300.1)
      widths: [
        ...new Set(
          [...card.querySelectorAll(".nm-part")]
            .filter((e) => getComputedStyle(e).gridColumnStart !== "1" || getComputedStyle(e).gridColumnEnd !== "-1")
            .map((e) => Math.round(e.getBoundingClientRect().width)),
        ),
      ],
      lastFull: (() => {
        const e = [...card.querySelectorAll(".nm-eggs")].at(-1)?.querySelector(".nm-part:last-child"),
          g = e?.parentElement?.getBoundingClientRect(),
          b = e?.getBoundingClientRect();
        return !!(g && b) && Math.abs(b.width - g.width) < 2;
      })(),
      cols: new Set([...card.querySelectorAll(".nm-part")].map((e) => Math.round(e.getBoundingClientRect().left))).size,
      justify: [...card.querySelectorAll(".nm-text")].filter((e) => getComputedStyle(e).textAlign === "justify").length,
    };
  });
  check(
    `${w}x${h} หัวหน้าชื่อกับเสียงอ่าน`,
    r.hero === "Medikammer" && (r.say ?? "").includes("มิดิคัมเมอร์"),
    `${r.hero} ${r.say}`,
  );
  check(
    `${w}x${h} ความหมายสองส่วน อีสเตอร์เอ้กห้าข้อ`,
    r.parts === 2 && r.eggs.join(",") === "ห้องยา,Kama,แคม,Cumming,จุดเริ่มต้น",
    `${r.parts} ${r.eggs}`,
  );
  check(`${w}x${h} อีสเตอร์เอ้กห้องยาอยู่ คำถามหัวใจอยู่`, r.medikament && r.ask);
  check(
    `${w}x${h} อีสเตอร์เอ้กเรื่องเพศครบ Kama แคม Cumming หนังผู้ใหญ่`,
    r.sex.length === 0,
    r.sex.length ? "ขาด " + r.sex.join(",") : "",
  );
  check(`${w}x${h} ไม่มีจุดกลาง · ในข้อความ`, !r.dot);
  check(`${w}x${h} ไม่มีของล้นกรอบ การ์ดอยู่ในกรอบ`, r.over === 0 && r.out === 0, `ล้น ${r.over} นอกกรอบ ${r.out}`);
  check(
    `${w}x${h} คำว่าชั้นหนังสองที่กับจุดสุดยอดผูกไว้ ไม่ถูกตัดคนละบรรทัด`,
    r.bound === 3 && r.split === 0,
    `ผูก ${r.bound} ตัด ${r.split}`,
  );
  check(
    `${w}x${h} การ์ดกว้างเท่ากัน สองคอลัมน์ การ์ดเดี่ยวท้ายยืดเต็มแถว`,
    r.widths.length === 1 && r.cols === 2 && r.lastFull,
    `ความกว้าง ${r.widths} คอลัมน์ ${r.cols}`,
  );
  check(`${w}x${h} ข้อความในการ์ดไม่กระจายเต็มบรรทัด`, r.justify === 0, `กระจาย ${r.justify}`);
}
