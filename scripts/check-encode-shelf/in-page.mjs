// ตัววัดของชั้นไฟล์ที่แปลง รันในหน้าเว็บหลัง installMeasure ของ check-encode ห้ามอ้างของข้างนอก (BUGS ข้อ 1105) · ผลอยู่ที่ window.__shelf
export function installShelf() {
  const { FOCUS, seen, all, inView, short, style, ground, light, over, rgba, hasText } = window.__see;
  const round = (n, d = 1) => Number(n.toFixed(d));
  const cards = () => all(document, "[data-es-card]");
  const ids = () => cards().map((c) => c.dataset.esCard);

  /** กล่องเลื่อนของหน้าที่เห็นอยู่ */
  const scroller = () => all(document, "[data-es-list]")[0] ?? null;

  /** ปกทุกใบที่วาดอยู่ · slot สัดส่วนช่อง cut ถูกตัด squash ถูกบีบ เป็นร้อยละ over ล้นช่องกี่จุด */
  const covers = () =>
    cards().flatMap((card) => {
      const img = all(card, "img")[0];
      if (!img?.naturalWidth) return [];
      const a = img.offsetWidth / img.offsetHeight,
        n = img.naturalWidth / img.naturalHeight,
        off = (1 - Math.min(a / n, n / a)) * 100,
        { objectFit } = style(img),
        box = (img.closest(".cover") ?? img.parentElement).getBoundingClientRect(),
        r = img.getBoundingClientRect();
      return [
        {
          id: card.dataset.esCard,
          slot: round(box.width / box.height, 3),
          cut: objectFit === "cover" ? round(off) : 0,
          squash: objectFit === "fill" ? round(off) : 0,
          over: Math.round(Math.max(0, r.right - box.right, box.left - r.left, r.bottom - box.bottom, box.top - r.top)),
          radius: style(img).borderRadius,
        },
      ];
    });

  /** แถวของการ์ดตามที่ตาเห็น แต่ละใบคือซ้ายกับกว้างของช่องปก */
  const rows = () => {
    const out = [];
    for (const card of cards()) {
      const r = card.getBoundingClientRect(),
        last = out.at(-1);
      if (last && Math.abs(last.top - r.top) < 4) last.cells.push({ x: round(r.left), w: round(r.width) });
      else out.push({ top: r.top, cells: [{ x: round(r.left), w: round(r.width) }] });
    }
    return out.map((r) => r.cells);
  };

  /** ช่วงว่างในช่องที่เห็นตอนนี้ แถวใกล้จอวาดไม่ทันจะเห็นเป็นช่องโหว่ · คืนความสูงของช่องโหว่ใหญ่สุดเป็นส่วนของความสูงแถว */
  const hole = () => {
    const box = scroller();
    if (!box) return 9;
    const v = box.getBoundingClientRect(),
      seenRows = [];
    for (const c of box.querySelectorAll("[data-es-card]")) {
      const r = c.getBoundingClientRect();
      if (r.bottom > v.top && r.top < v.bottom) seenRows.push([r.top, r.bottom]);
    }
    if (!seenRows.length) return 9;
    seenRows.sort((a, b) => a[0] - b[0]);
    const tall = seenRows[0][1] - seenRows[0][0],
      atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - tall,
      atTop = box.scrollTop < tall;
    let end = atTop ? seenRows[0][0] : v.top,
      worst = 0;
    for (const [top, bottom] of [...seenRows, ...(atEnd ? [] : [[v.bottom, v.bottom]])]) {
      worst = Math.max(worst, top - end);
      end = Math.max(end, bottom);
    }
    return round(worst / tall, 2);
  };
  /** จดเวลาทุกเฟรมกับช่องโหว่ระหว่างเลื่อน เรียก stop แล้วได้สรุป */
  const watchFrames = () => {
    const gaps = [],
      holes = [],
      most = { drawn: 0 };
    let last = 0,
      live = true;
    const step = (now) => {
      if (!live) return;
      if (last) gaps.push(now - last);
      last = now;
      holes.push(hole());
      most.drawn = Math.max(most.drawn, document.querySelectorAll("[data-es-card]").length);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    window.__shelf.stop = () => {
      live = false;
      const order = gaps.toSorted((a, b) => a - b),
        at = (p) => round(order[Math.min(order.length - 1, Math.floor(order.length * p))] ?? 999);
      return {
        เฟรม: gaps.length,
        กลาง: at(0.5),
        ช้า5ใน100: at(0.95),
        ช้าสุด: at(1),
        โหว่: Math.max(...holes),
        การ์ดที่วาด: most.drawn,
      };
    };
  };

  /** ตัวหนังสือบนการ์ดที่จาง นับความจางของทุกชั้นที่ครอบด้วย ตัววัดกลางดูแค่สีตัวหนังสือ */
  const faded = () => {
    const bad = [];
    // แถวที่ยังเลื่อนไม่ถึงยังไม่ค่อย ๆ ขึ้น จางสนิทอยู่
    for (const card of all(document, '[data-es-card]:not([data-here="yes"])').filter(inView))
      for (const e of all(card, "*").filter(hasText)) {
        let alpha = 1;
        for (let x = e; x && x !== document.body; x = x.parentElement) alpha *= Number(style(x).opacity);
        const bg = ground(e);
        if (!bg) continue;
        const ink = over(rgba(style(e).color), bg).map((v, i) => (i < 3 ? v * alpha + bg[i] * (1 - alpha) : 1)),
          [hi, lo] = [light(ink), light(bg)].sort((a, b) => b - a),
          ratio = (hi + 0.05) / (lo + 0.05);
        if (ratio < 2.6) bad.push(`“${short(e.textContent)}” ${ratio.toFixed(2)}`);
      }
    return [...new Set(bad)];
  };

  /** ชื่อปุ่มไว้เทียบว่ากดครบ · เลขรายการไม่นับเป็นคนละปุ่ม */
  const keyOf = (e) => {
    // แถวคะแนนของไฟล์ที่แปลง check-lab.mjs กดแล้ว
    if (e.closest(".infotip, [data-es-out=score]")) return null;
    if (e.matches(".infob")) return `ⓘ ${e.dataset.info}`;
    const item = e.closest("[data-mm]");
    if (item) return `เมนู ${item.dataset.mm}`;
    for (let x = e; x && x !== document.body; x = x.parentElement)
      for (const { name, value } of x.attributes) {
        const own = name.startsWith("data-es-") && name.slice(8);
        if (!own || ["row", "detail"].includes(own)) continue;
        if (own === "card") return e === x || e.matches(".book") ? "การ์ด" : `การ์ด ${short(e.className)}`;
        if (own === "act") return `ปุ่ม ${value}`;
        // คำบนปุ่มมีจำนวนเรื่องที่เปลี่ยนไปเรื่อย
        if (["filter", "sort"].includes(own)) return own;
        return x === e ? own : `${own} ${short(e.getAttribute("aria-label") || e.textContent, 20)}`;
      }
    return `ไม่มีชื่อ “${short(e.getAttribute("aria-label") || e.textContent, 40)}”`;
  };
  const told = new Set();
  const tell = (kind, e) => {
    const key = keyOf(e);
    if (!key || told.has(kind + key)) return;
    told.add(kind + key);
    window.__shelfNote(kind, key);
  };
  const AREA = ["[data-encshelf]", "[data-es-detail]", ".dlg", "[data-ctxmenu]"];
  const scan = () => {
    for (const e of all(document, AREA.map((a) => `${a} :is(${FOCUS}, [data-mm])`).join()))
      if (e.getAttribute("role") !== "option") tell("seen", e);
  };
  let due = 0;
  new MutationObserver(() => (due ||= setTimeout(() => ((due = 0), scan()), 40))).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
  });
  for (const type of ["click", "input", "keydown", "pointerdown"])
    addEventListener(
      type,
      (ev) => {
        const e = ev.target.closest?.(`${FOCUS}, [data-mm]`);
        if (e && AREA.some((a) => e.closest(a)) && seen(e)) tell("hit", e);
      },
      true,
    );

  window.__shelf = { cards, ids, scroller, covers, rows, hole, watchFrames, faded };
}
