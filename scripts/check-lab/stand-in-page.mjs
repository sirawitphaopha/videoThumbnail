// โครงของหน้าตัวแทน รันในหน้าเว็บ ห้ามอ้างของข้างนอก (stand-in.mjs) · ทำตามกติกาในต้นไฟล์ 4.2-ตัวตรวจ.md ให้ถูกทุกข้อ แบบสั้นที่สุด
// parts แต่ละตัวเติมหน้าของตัวเองลง P.pages เติมหน้าต่างซ้อนลง P.dialogs และเติมตัวฟังเหตุการณ์ลง P.hears
export function standIn({ fields, KIND }, parts) {
  const invoke = (cmd, args = {}) => window.__TAURI_INTERNALS__.invoke(cmd, args),
    NS = "http://www.w3.org/2000/svg";
  const icon = () => {
    const s = document.createElementNS(NS, "svg"),
      c = document.createElementNS(NS, "circle");
    for (const [k, v] of Object.entries({ width: 14, height: 14, viewBox: "0 0 14 14" })) s.setAttribute(k, v);
    for (const [k, v] of Object.entries({ cx: 7, cy: 7, r: 5, fill: "currentColor" })) c.setAttribute(k, v);
    s.append(c);
    return s;
  };
  /** ชื่อขึ้นต้นด้วย on คือตัวรับเหตุการณ์ null กับ false คือไม่ใส่ */
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {}))
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== null && v !== false && v !== undefined) e.setAttribute(k, v === true ? "" : v);
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  /** mark คือชื่อ data-* กับค่าของมัน · why บอกว่ากดไม่ได้เพราะอะไร ว่างคือกดได้ */
  const button = (mark, text, run, why = "", more = {}) =>
    h(
      "button",
      {
        type: "button",
        ...mark,
        "aria-disabled": why ? "true" : null,
        title: why || null,
        onclick: () => !why && run(),
        ...more,
      },
      icon(),
      text,
    );
  const size = (bytes) => {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let [v, i] = [bytes, 0];
    for (; v >= 1024 && i < 4; i++) v /= 1024;
    return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
  };
  const time = (s) => `${Math.floor(s / 60)} นาที ${Math.round(s % 60)} วินาที`;

  /** Butteraugli อยู่ในช่วง 0 ถึง 2 ต้องสองตำแหน่ง */
  const scoreText = (kind, value) => value.toFixed(kind === "butteraugli" ? 2 : 1);

  const at = { page: "encode", tone: "", settings: {} },
    P = {
      at,
      h,
      icon,
      button,
      invoke,
      draw,
      size,
      time,
      scoreText,
      fields,
      KIND,
      pages: {},
      dialogs: [],
      hears: [],
      escape: [],
    };
  P.show = (page) => {
    at.page = page;
    draw();
  };
  for (const part of parts) part(P);

  const NAV = { encode: "แปลงวิดีโอ", encshelf: "ไฟล์ที่แปลง" };
  /** วาดใหม่ทั้งหน้า ช่องที่พิมพ์อยู่ได้เคอร์เซอร์คืน */
  function draw() {
    const typing = document.activeElement?.closest?.("[data-key]")?.dataset.key;
    root.replaceChildren(
      h(
        "div",
        { "data-navlist": "" },
        Object.entries(NAV).map(([id, text]) =>
          button({ "data-nav": id, class: `nav${at.page === id ? " on" : ""}` }, text, () => P.show(id)),
        ),
      ),
      P.pages[at.page](),
      ...P.dialogs.map((make) => make()).filter(Boolean),
    );
    if (typing) root.querySelector(`[data-key="${typing}"]`)?.focus();
  }
  const root = h("div", { id: "root" });
  document.body.append(root);
  window.__hear((name, payload) => P.hears.forEach((f) => f(name, payload)));
  // ปิดทีละชั้น บนสุดก่อน
  addEventListener("keydown", (e) => e.key === "Escape" && P.escape.some((close) => close()));
  void (async () => {
    at.settings = (await invoke("get_settings")).settings;
    document.body.classList.toggle("night", at.settings.tone === "night");
    await P.start?.();
    draw();
  })();
}
