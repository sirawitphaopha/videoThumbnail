// ตัวอ่านรายการเรื่องที่คุ้มบนจอ รันในหน้าเว็บหลัง installLab กับ installAim ห้ามอ้างของข้างนอก (แผน encode ชั้น 4.3) · ผลอยู่ที่ window.__worth
export function installWorth() {
  const { said, able, told } = window.__lab;
  /** กล่องที่เลื่อนรายการ */
  const scroller = () => {
    for (let p = document.querySelector("[data-worth-row]")?.parentElement; p; p = p.parentElement)
      if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    return null;
  };
  const read = (r) => {
    const at = (name) => r.querySelector(`[data-worth-${name}]`),
      tick = at("tick");
    return {
      movie: r.dataset.worthRow,
      text: said(r),
      told: told(r),
      gain: said(at("gain")),
      why: said(at("why")),
      size: said(at("size")),
      queued: said(at("queued")),
      ticked: tick?.getAttribute("aria-checked") === "true",
      able: able(tick),
      hint: told(tick) + told(at("queued")),
    };
  };
  /** แถวที่วาดของข้างในแล้ว แถวไกลจอเป็นกล่องเปล่าไม่นับ */
  const drawn = () =>
    [...document.querySelectorAll("[data-worth-row]")].filter((r) => r.querySelector("[data-worth-gain]"));
  /** แถวที่ตาเห็นอยู่ ทับช่องเลื่อนอย่างน้อยครึ่งแถว ตามลำดับบนลงล่าง */
  const seen = () => {
    const box = scroller()?.getBoundingClientRect();
    if (!box) return [];
    return [...document.querySelectorAll("[data-worth-row]")]
      .filter((r) => {
        const b = r.getBoundingClientRect(),
          show = Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top);
        return b.height > 0 && show > b.height / 2;
      })
      .toSorted((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map(read);
  };
  /** ช่องที่เห็นอยู่ไม่มีแถว วาดตามไม่ทัน จิ้มลงมาทีละสิบสองจุดกลางกล่อง */
  const holes = () => {
    const s = scroller(),
      box = s.getBoundingClientRect(),
      bad = [];
    for (let y = box.top + 6; y < box.bottom - 6; y += 12) {
      const hit = document.elementFromPoint(box.left + box.width / 2, y),
        row = hit?.closest?.("[data-worth-row]");
      if (hit && s.contains(hit) && row && !row.querySelector("[data-worth-gain]")) bad.push(Math.round(y - box.top));
    }
    return bad;
  };
  const frame = () => new Promise((r) => requestAnimationFrame(() => r(performance.now())));
  /** เลื่อนจากบนสุดถึงล่างสุดเป็นจังหวะเท่ากัน จดทุกเฟรมว่าวาดกี่แถว มีช่องว่างไหม แต่ละเฟรมห่างกันกี่มิลลิวินาที */
  const glide = async (steps) => {
    const s = scroller(),
      top = s.scrollHeight - s.clientHeight,
      out = { most: 0, holes: 0, gaps: [], rows: new Set() };
    let was = await frame();
    for (let i = 0; i <= steps; i++) {
      s.scrollTop = (top * i) / steps;
      const now = await frame();
      out.gaps.push(now - was);
      was = now;
      out.most = Math.max(out.most, drawn().length);
      if (holes().length) out.holes++;
      for (const r of seen()) out.rows.add(r.movie);
    }
    return { ...out, rows: [...out.rows], end: s.scrollTop >= top - 2 };
  };
  /** เลื่อนไปสัดส่วนนี้ของรายการ รอวาดสองเฟรม */
  const jump = async (share) => {
    const s = scroller();
    s.scrollTop = (s.scrollHeight - s.clientHeight) * share;
    await frame();
    await frame();
  };
  /** จำนวนแถวที่ตาเห็นพร้อมกันได้ */
  const fits = () => {
    const [r] = drawn();
    return Math.ceil(scroller().clientHeight / r.getBoundingClientRect().height);
  };
  window.__worth = { scroller, drawn, seen, glide, jump, fits, frame, read };
}
