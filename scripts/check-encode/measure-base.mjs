// ของที่ตัววัดหน้าตาทุกข้อใช้ร่วมกัน หาชื่อ หาช่องที่มองเห็น อ่านสี (BUGS ข้อ 1069) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// ผลอยู่ที่ window.__see ตัววัดอยู่ measure.mjs
export function installSee() {
  const FOCUS = "button, input, textarea, [role=switch], [role=slider], [role=option], [tabindex='0']",
    NO_HINT = "[aria-hidden=true]";
  const style = getComputedStyle;
  const seen = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && style(e).visibility !== "hidden";
  };
  const hasText = (e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim());
  /** กรอบของตัวหนังสือทีละบรรทัด เฉพาะข้อความของชิ้นนี้เอง ไม่รวมชิ้นลูก */
  const lines = (e) =>
    [...e.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE && n.data.trim())
      .flatMap((n) => {
        const range = document.createRange();
        range.selectNode(n);
        return [...range.getClientRects()];
      });
  const short = (text, n = 28) => (text ?? "").trim().replace(/\s+/g, " ").slice(0, n);
  /** ข้อความที่ตาเห็นของทุกชิ้นที่ตรง css · ตัดอักษรที่มองไม่เห็นซึ่งใส่ไว้คุมจุดตัดบรรทัดออก ไม่งั้นค้นคำไทยไม่เจอ */
  const said = (css) =>
    [...document.querySelectorAll(css)]
      .filter(seen)
      .map((e) => e.innerText)
      .join("\n")
      .replace(/[\u200b\u2060\u00ad]/g, "")
      .replace(/\u00a0/g, " ");
  /** ชื่อให้คนอ่าน ใช้ data-enc-* ที่ใกล้ที่สุด */
  const nameOf = (e) => {
    for (let x = e; x && x !== document.body; x = x.parentElement) {
      const d = [...x.attributes].find((a) => a.name.startsWith("data-enc-"));
      if (!d) continue;
      const own = d.name.slice(9) + (d.value ? `=${d.value.slice(0, 24)}` : "");
      return x === e ? own : `${own} > ${short(e.getAttribute("aria-label") || e.textContent || e.tagName)}`;
    }
    return `${e.className || e.tagName} ${short(e.textContent)}`;
  };
  const meet = (a, b) => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });
  /** ช่องที่มองเห็นของชิ้นหนึ่ง คือส่วนร่วมของกล่องเลื่อนกับกล่องตัดทุกชั้นที่ครอบอยู่ · own นับตัวมันเองด้วย ใช้กับตัวหนังสือที่ยาวกว่ากล่อง */
  const windowOf = (e, own = false) => {
    let r = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (let x = own ? e : e.parentElement; x; x = x.parentElement)
      if (/auto|scroll|hidden|clip/.test(style(x).overflowX + style(x).overflowY))
        r = meet(r, x.getBoundingClientRect());
    return r;
  };
  const inView = (e) => {
    const r = e.getBoundingClientRect(),
      w = windowOf(e);
    return r.top >= w.top - 1 && r.bottom <= w.bottom + 1 && r.left >= w.left - 1 && r.right <= w.right + 1;
  };
  const size = (r) => ({ w: r.right - r.left, h: r.bottom - r.top });
  const px = (n) => `${Math.round(n)} px`;
  const all = (root, css) => [...root.querySelectorAll(css)].filter(seen);
  /** ทุกคู่ในรายการ */
  const pairs = (list, fn) => list.forEach((a, i) => list.slice(i + 1).forEach((b) => fn(a, b)));
  const nested = (a, b) => a.contains(b) || b.contains(a);

  const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  dot.canvas.width = dot.canvas.height = 1;
  const read = new Map();
  /** สีทุกแบบของ CSS เป็นตัวเลข ให้เบราว์เซอร์วาดแล้วอ่านกลับ · วาดช้า หน้าหนึ่งมีสีไม่กี่สิบแบบแต่ถามหลายพันครั้ง จึงจำไว้ */
  const rgba = (color) => {
    const known = read.get(color);
    if (known) return known;
    dot.clearRect(0, 0, 1, 1);
    dot.fillStyle = color;
    dot.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
    read.set(color, [r, g, b, a / 255]);
    return [r, g, b, a / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = (c) => {
    const [r, g, b] = c
      .slice(0, 3)
      .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** สีพื้นจริงใต้ชิ้นนี้ · พื้นเป็นภาพหรือไล่สีวัดไม่ได้ คืน null */
  const ground = (e) => {
    const layers = [];
    for (let x = e; x; x = x.parentElement) {
      if (style(x).backgroundImage !== "none") return null;
      layers.push(rgba(style(x).backgroundColor));
      if (layers.at(-1)[3] === 1) break;
    }
    return layers.reverse().reduce((under, c) => over(c, under), [255, 255, 255, 1]);
  };
  window.__see = {
    said,
    FOCUS,
    NO_HINT,
    style,
    seen,
    hasText,
    lines,
    short,
    nameOf,
    meet,
    windowOf,
    inView,
    size,
    px,
    all,
    pairs,
    nested,
    light,
    over,
    rgba,
    ground,
  };
}
