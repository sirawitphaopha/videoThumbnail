// โครงของหน้าตัวแทน รันในหน้าเว็บ ห้ามอ้างของข้างนอก (stand-in.mjs) · ทำตามกติกาในต้นไฟล์ 3.2-ตัวตรวจ.md ให้ถูกทุกข้อ แบบสั้นที่สุด
// parts คือหน้าตั้งค่า หน้า encode และหน้าต่างตั้งค่าละเอียด แต่ละตัวเติมของของตัวเองลง P
export function standIn({ fields, codecs, KINDS }, parts) {
  const invoke = (cmd, args = {}) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  const NS = "http://www.w3.org/2000/svg";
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
  const button = (name, text, run, more = {}) =>
    h("button", { type: "button", [name]: "", onclick: () => !more["aria-disabled"] && run(), ...more }, icon(), text);

  const at = {
    page: "encode",
    list: [],
    settings: {},
    queue: { items: [] },
    trying: null,
    failed: null,
    picked: null,
    refused: null,
  };
  const exesOf = (codec) => at.list.filter((x) => x.exe.codec === codec),
    exeBy = (id) => at.list.find((x) => x.exe.id && x.exe.id === id)?.exe ?? null,
    defaultOf = (codec) => at.settings.encode?.exeDefault?.[codec] ?? "",
    fullName = (exe) => `${exe.name} ${exe.version}`;

  async function refresh() {
    at.settings = (await invoke("get_settings")).settings;
    at.list = (await invoke("venc_exe_list")) ?? [];
    document.body.classList.toggle("night", at.settings.tone === "night");
    draw();
    // รายชื่อ exe เปลี่ยนแล้วข้อขัดกันของคิวเปลี่ยนตาม แม้ค่าของงานเท่าเดิม
    await P.lookProblems();
  }

  const P = {
    adv: null,
    menu: null,
    at,
    h,
    icon,
    button,
    invoke,
    draw,
    refresh,
    exesOf,
    exeBy,
    defaultOf,
    fullName,
    fields,
    codecs,
    KINDS,
  };
  for (const part of parts) part(P);

  /** วาดใหม่ทั้งหน้า ช่องที่พิมพ์อยู่ได้เคอร์เซอร์คืน */
  function draw() {
    const typing = document.activeElement?.closest?.("[data-adv-f]")?.dataset.advF;
    const nav = (id, text) =>
      h(
        "button",
        {
          type: "button",
          class: "nav" + (at.page === id ? " on" : ""),
          "data-nav": id,
          onclick: () => ((at.page = id), void refresh()),
        },
        icon(),
        text,
      );
    root.replaceChildren(
      h("div", { "data-navlist": "" }, nav("encode", "แปลงวิดีโอ"), nav("settings", "ตั้งค่า")),
      at.page === "encode" ? P.encodePage() : P.settingsPage(),
      ...(P.adv ? [P.advDialog()] : []),
      ...(at.refused
        ? [
            h(
              "div",
              { class: "dlg" },
              at.refused,
              button("data-ok", "รับทราบ", () => ((at.refused = null), draw())),
            ),
          ]
        : []),
      ...(P.menu ? [P.menu] : []),
    );
    if (typing) root.querySelector(`[data-adv-f="${typing}"] input`)?.focus();
  }
  const root = h("div", { id: "root" });
  document.body.append(root);
  window.__hear((name, payload) => {
    if (name === "venc-queue") {
      at.queue = payload;
      draw();
      void P.lookProblems();
    }
    if (name === "venc-progress" && payload.id === "exe" && at.trying !== null) {
      at.trying = payload.step.phase;
      draw();
    }
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (P.menu) P.menu = null;
    else P.adv = null;
    draw();
  });
  void (async () => {
    at.queue = await invoke("venc_queue");
    await refresh();
  })();
}
