// หน้าต่างตั้งค่าละเอียดของหน้าตัวแทน ช่องเลือกตัว ค่าที่ใช้ไม่ได้ ปุ่มสลับ และคำสั่งจริง (stand-in-page.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// values จำค่าที่ตั้งไว้ทุกตัว แม้ตัวที่เลือกอยู่ใช้ไม่ได้
export function standInAdv(P) {
  const { at, h, icon, button, invoke, draw, refresh, exesOf, exeBy, defaultOf, fullName, fields, codecs, KINDS } = P;
  const newVideo = (encoder, base) => ({ ...base, encoder, exe: defaultOf(encoder), params: {} });
  function openAdv() {
    const item = at.queue.items.find((i) => i.id === at.picked) ?? at.queue.items[0],
      { video } = item.job.spec;
    P.adv = {
      item,
      encoder: video.encoder,
      kept: { [video.encoder]: { video, values: { ...video.params } } },
      runs: [],
    };
    void ask();
  }
  const now = () => P.adv.kept[P.adv.encoder];
  const rowsOf = (codec) => [
    ...fields[codec],
    ...[...new Set(exesOf(codec).flatMap((x) => x.exe.adds))].map((name) => ({ name, use: "no", adds: true })),
  ];
  const can = (f, exe) =>
    f.use === "yes" || (!!exe && (f.adds ? exe.adds.includes(f.name) : KINDS.includes(P.adv.encoder)));
  const specNow = () => {
    const { video, values } = now(),
      exe = exeBy(video.exe),
      blocked = new Set(rowsOf(P.adv.encoder).flatMap((f) => (can(f, exe) ? [] : [f.name]))),
      params = Object.fromEntries(Object.entries(values).filter(([k, v]) => v && !blocked.has(k)));
    return { ...P.adv.item.job.spec, video: { ...video, params } };
  };
  let asked = 0;
  async function ask() {
    const turn = ++asked;
    P.adv.busy = true;
    draw();
    const job = { ...P.adv.item.job, spec: specNow() },
      { runs } = await invoke("venc_command_parts", { job });
    if (turn !== asked || !P.adv) return;
    Object.assign(P.adv, { runs, busy: false });
    draw();
  }
  const setExe = (id) => {
    now().video = { ...now().video, exe: id };
    void ask();
  };
  function setCodec(id) {
    P.adv.kept[id] ??= { video: newVideo(id, P.adv.item.job.spec.video), values: {} };
    P.adv.encoder = id;
    void ask();
  }
  const pop = (anchor, options, use) => {
    const r = anchor.getBoundingClientRect();
    P.menu = h(
      "div",
      { class: "menu", role: "listbox", style: `left:${r.left}px;top:${r.bottom}px` },
      options.map(({ value, text }) =>
        h("div", { role: "option", onclick: () => ((P.menu = null), draw(), use(value)) }, icon(), ` ${text}`),
      ),
    );
    draw();
  };
  function advRow(f) {
    const exe = exeBy(now().video.exe),
      usable = can(f, exe),
      value = now().values[f.name] ?? "",
      helper = KINDS.includes(P.adv.encoder) && !usable,
      other = helper && exesOf(P.adv.encoder).find((x) => x.state === "ready" && can(f, x.exe.id ? x.exe : null));
    const label = !other ? "เพิ่มตัวเข้ารหัส" : `ใช้ ${fullName(other.exe)}`;
    return h(
      "div",
      {
        class: "line adv-row",
        "data-adv-f": f.name,
        "data-use": usable ? "yes" : "no",
        "data-off": !usable,
        "data-changed": !!value,
      },
      h("span", { "data-adv-name": "" }, f.name),
      usable &&
        h(
          "span",
          { "data-adv-in": "" },
          h("input", { value, oninput: (e) => ((now().values[f.name] = e.target.value), void ask()) }),
        ),
      !usable && h("span", { "data-adv-why": "" }, icon(), helper ? " ตัวที่เลือกอยู่ไม่มีค่านี้" : ` ${f.why ?? "ใช้ไม่ได้"}`),
      helper &&
        h(
          "button",
          {
            type: "button",
            "data-adv-switch": other ? other.exe.id : "",
            onclick: () => (other ? setExe(other.exe.id) : toSettings()),
          },
          icon(),
          label,
        ),
    );
  }
  function toSettings() {
    Object.assign(at, { page: "settings" });
    P.adv = null;
    void refresh();
  }
  async function useAdv() {
    await invoke("venc_queue_set", { ids: [P.adv.item.id], spec: specNow() });
    P.adv = null;
    draw();
  }
  function advDialog() {
    const { video } = now(),
      exes = exesOf(P.adv.encoder),
      codec = codecs.find((c) => c.id === P.adv.encoder);
    return h(
      "div",
      { class: "dlg", role: "dialog" },
      h(
        "div",
        { "data-encadv": "", "data-enc-dlg": "adv", "data-ready": "", "data-codec": P.adv.encoder },
        h(
          "div",
          { class: "line" },
          h(
            "span",
            { "data-adv-codec": "" },
            h(
              "button",
              {
                type: "button",
                class: "dd",
                onclick: (e) =>
                  pop(
                    e.currentTarget,
                    codecs.map((c) => ({ value: c.id, text: c.label })),
                    setCodec,
                  ),
              },
              icon(),
              codec.label,
            ),
          ),
          exes.length > 1 &&
            h(
              "span",
              { "data-adv-exe": "" },
              h(
                "button",
                {
                  type: "button",
                  class: "dd",
                  onclick: (e) =>
                    pop(
                      e.currentTarget,
                      exes.map((x) => ({ value: x.exe.id, text: fullName(x.exe) })),
                      setExe,
                    ),
                },
                icon(),
                fullName(exeBy(video.exe) ?? exes[0].exe),
              ),
            ),
          h("span", { "data-adv-search": "" }, h("input", { "aria-label": "ค้นหาค่า" })),
          h(
            "span",
            { "data-adv-full": "" },
            h("button", { type: "button", role: "switch", "aria-checked": "true" }, icon(), "ทุกค่า"),
          ),
        ),
        h("div", { "data-adv-list": "" }, rowsOf(P.adv.encoder).map(advRow)),
        h(
          "div",
          { "data-adv-cmd": "", "data-busy": !!P.adv.busy },
          P.adv.runs.map((run) =>
            h(
              "p",
              { "data-adv-run": "" },
              run.map((p) => h("span", p.field ? { "data-adv-chip": p.field } : {}, p.text)),
            ),
          ),
        ),
        h(
          "div",
          { class: "line" },
          button("data-adv-cancel", "ยกเลิก", () => ((P.adv = null), draw())),
          button("data-adv-ok", "ใช้ค่านี้", useAdv),
        ),
      ),
    );
  }
  Object.assign(P, { openAdv, advDialog });
}
