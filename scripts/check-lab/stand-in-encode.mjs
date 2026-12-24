// คิว หัวข้อคุณภาพ และหน้าต่างตั้งค่าละเอียดของหน้าตัวแทน (stand-in-page.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function standInEncode(P) {
  const { at, h, icon, button, invoke, draw, fields } = P,
    TABS = ["main", "frame", "rate", "analysis", "misc"];
  let queue = { items: [] },
    picked = null,
    /** หน้าต่างตั้งค่าละเอียดที่เปิดอยู่ video คือค่าที่ยังไม่กดใช้ */
    adv = null;
  P.start = async () => (queue = (await invoke("venc_queue")) ?? queue);
  P.hears.push((name, payload) => {
    if (name !== "venc-queue") return;
    queue = payload;
    draw();
  });
  const chosen = () => queue.items.find((i) => i.id === picked) ?? queue.items[0] ?? null;
  const bindOf = (f) => f.bind ?? `params.${f.name}`;
  /** อ่านกับเขียนค่าด้วยชื่อเดียวกับที่ส่งให้ห้องลอง */
  const read = (video, field) => {
    if (field === "exe") return video.exe ?? "";
    const [group, ...rest] = field.split("."),
      name = rest.join(".");
    return String((group === "params" ? video.params[name] : video.rate[name]) ?? "");
  };
  const write = (video, field, value) => {
    const next = structuredClone(video),
      name = field.slice(field.indexOf(".") + 1);
    if (field === "exe") next.exe = value;
    else if (field.startsWith("params.")) {
      if (value === "") delete next.params[name];
      else next.params[name] = value;
    } else Object.assign(next.rate, { [name]: Number(value), mode: "crf" });
    return next;
  };
  const save = (item, video) => invoke("venc_queue_set", { ids: [item.id], spec: { ...item.job.spec, video } });

  const NONE = "ใส่ไฟล์เข้าคิวก่อน ห้องลองต้องใช้ภาพจากหนังจริง";
  /** ปุ่มเปิดห้อง get อ่านค่าล่าสุด set ใส่ค่าที่กดใช้กลับ */
  const labButton = (field, name, get, set) =>
    button(
      { "data-lab-open": field },
      "ลองค่า",
      () => P.openLab({ field, name, item: chosen(), video: get(), set, read }),
      chosen() ? "" : NONE,
    );

  P.pages.encode = () => {
    const item = chosen();
    return h(
      "main",
      { "data-encodepage": "" },
      queue.items.map((i) =>
        h(
          "div",
          { "data-enc-row": i.id, "data-state": i.state },
          h("span", { "data-enc-title": "", onclick: () => ((picked = i.id), draw()) }, i.title),
        ),
      ),
      h(
        "section",
        { "data-enc-quality": "", class: "line" },
        h("input", {
          "aria-label": "crf",
          "data-enc-crf-in": "",
          value: item?.job.spec.video.rate.crf ?? 20,
          onchange: (e) => item && save(item, write(item.job.spec.video, "rate.crf", e.target.value)),
        }),
        labButton(
          "rate.crf",
          "crf",
          () => chosen().job.spec.video,
          (value) => save(chosen(), write(chosen().job.spec.video, "rate.crf", value)),
        ),
        button({ "data-enc-adv": "" }, "ตั้งค่าละเอียด", openAdv),
      ),
    );
  };

  function openAdv() {
    const item = chosen();
    adv = { item, video: structuredClone(item.job.spec.video), runs: [], busy: true, tab: "main" };
    void ask();
  }
  let asked = 0;
  async function ask() {
    const turn = ++asked;
    adv.busy = true;
    draw();
    const { runs } = await invoke("venc_command_parts", {
      job: { ...adv.item.job, spec: { ...adv.item.job.spec, video: adv.video } },
    });
    if (turn !== asked || !adv) return;
    Object.assign(adv, { runs, busy: false });
    draw();
  }
  const put = (field, value) => {
    adv.video = write(adv.video, field, value);
    void ask();
  };
  const row = (f) => {
    const field = bindOf(f),
      usable = f.use === "yes";
    return h(
      "div",
      { class: "line adv-row", "data-adv-f": f.name, "data-use": f.use },
      h("span", { "data-adv-name": "" }, f.name),
      usable
        ? h(
            "span",
            { "data-adv-in": "" },
            h("input", {
              "data-key": f.name,
              "aria-label": f.name,
              value: read(adv.video, field),
              oninput: (e) => put(field, e.target.value),
            }),
          )
        : h("span", { "data-adv-why": "" }, icon(), f.why),
      usable &&
        labButton(
          field,
          f.name,
          () => adv.video,
          (value) => put(field, value),
        ),
    );
  };
  P.dialogs.push(
    () =>
      adv &&
      at.page === "encode" &&
      h(
        "div",
        { class: "dlg", role: "dialog" },
        h(
          "div",
          { "data-encadv": "", "data-ready": "", "data-codec": "x265" },
          h(
            "span",
            { "data-adv-full": "" },
            h("button", { type: "button", role: "switch", "aria-checked": "true" }, icon(), "ทุกค่า"),
          ),
          (at.settings.encode?.exes ?? []).length > 0 &&
            h(
              "span",
              { "data-adv-exe": "" },
              labButton(
                "exe",
                "ตัวเข้ารหัส",
                () => adv.video,
                (value) => put("exe", value),
              ),
            ),
          TABS.map((id) =>
            button({ "data-adv-tab": id, role: "tab", "aria-selected": String(id === adv.tab) }, id, () => {
              adv.tab = id;
              draw();
            }),
          ),
          h("div", { "data-adv-list": "" }, fields.filter((f) => f.tab === adv.tab).map(row)),
          h(
            "div",
            { "data-adv-cmd": "", "data-busy": adv.busy },
            adv.runs.map((run) => h("p", { "data-adv-run": "" }, run.map((p) => p.text).join(""))),
          ),
          button({ "data-adv-cancel": "" }, "ยกเลิก", () => ((adv = null), draw())),
          button({ "data-adv-ok": "" }, "ใช้ค่านี้", async () => {
            await save(adv.item, adv.video);
            adv = null;
            draw();
          }),
        ),
      ),
  );
  P.escape.push(() => {
    if (!adv || P.lab) return false;
    adv = null;
    draw();
    return true;
  });
}
