// หัวข้อตัวเข้ารหัสในหน้าตั้งค่าของหน้าตัวแทน รายชื่อ เพิ่ม ลอง ค่าตั้งต้น เอาออก (stand-in-page.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function standInSettings(P) {
  const { at, h, icon, button, invoke, draw, refresh, exesOf, defaultOf } = P;
  async function add(path) {
    if (at.trying !== null || !path) return;
    Object.assign(at, { trying: "กำลังเริ่มลอง", failed: null });
    draw();
    try {
      at.failed = (await invoke("venc_exe_add", { path })).why || null;
    } catch (e) {
      if (e.kind !== "cancelled") at.failed = e.title;
    }
    at.trying = null;
    await refresh();
  }
  const setDefault = async (codec, id) => {
    const { encode } = at.settings;
    await invoke("set_settings", {
      patch: { encode: { ...encode, exeDefault: { ...encode.exeDefault, [codec]: id } } },
    });
    await refresh();
  };
  const remove = async (id) => {
    await invoke("venc_exe_remove", { id });
    await refresh();
  };
  function exeRow({ exe, state, why }) {
    const cutAt = exe.path.lastIndexOf("\\"),
      chosen = defaultOf(exe.codec) === exe.id,
      alone = exesOf(exe.codec).length < 2;
    return h(
      "div",
      { "data-ex": exe.id, "data-state": state, "data-default": chosen },
      h("b", { "data-ex-name": "" }, icon(), ` ${exe.name}`),
      h("span", { "data-ex-version": "" }, exe.version),
      h("span", { "data-ex-kind": "" }, icon(), exe.id ? (exe.mod ? " แก้เพิ่มจากต้นฉบับ" : " ต้นฉบับ") : " แนบมากับโปรแกรม"),
      h(
        "span",
        { class: "line" },
        !alone && !chosen && button("data-ex-default", "ใช้เป็นค่าตั้งต้น", () => setDefault(exe.codec, exe.id)),
        state === "changed" && button("data-ex-retry", "ลองอีกครั้ง", () => add(exe.path)),
        exe.id && button("data-ex-open", "เปิดโฟลเดอร์", () => invoke("reveal_movie", { path: exe.path })),
        exe.id && button("data-ex-remove", "เอาออก", () => remove(exe.id)),
      ),
      h(
        "span",
        { "data-ex-path": "", title: exe.path },
        h("span", {}, exe.path.slice(0, cutAt)),
        h("b", {}, exe.path.slice(cutAt)),
      ),
      exe.adds.length > 0 &&
        h(
          "span",
          { "data-ex-adds": "", title: exe.adds.join(" ") },
          exe.adds.length > 6 ? `มีค่าเพิ่ม ${exe.adds.length} ค่า` : `มีค่าเพิ่ม ${exe.adds.join(" ")}`,
        ),
      why && h("span", { "data-ex-why": "" }, icon(), ` ${why}`),
    );
  }
  function settingsPage() {
    const busy = at.trying !== null;
    return h(
      "main",
      {},
      h(
        "nav",
        {},
        h(
          "button",
          { "data-setnav": "vencoders", type: "button", onclick: () => void refresh() },
          icon(),
          "ตัวเข้ารหัสวิดีโอ",
        ),
      ),
      h(
        "section",
        { id: "set-vencoders", "data-ex-list": "" },
        h(
          "div",
          { class: "line" },
          button(
            "data-ex-add",
            "เพิ่มตัวเข้ารหัส",
            async () => add(await invoke("plugin:dialog|open", { options: { multiple: false } })),
            { "aria-disabled": busy ? "true" : null, title: busy ? "รอให้ลองตัวนี้เสร็จก่อน" : null },
          ),
          busy &&
            h(
              "span",
              { class: "line", "data-ex-trying": "", role: "status" },
              icon(),
              at.trying,
              button("data-ex-stop", "ยกเลิก", () => invoke("venc_stop", { id: "exe" })),
            ),
          at.failed &&
            h(
              "span",
              { class: "line", "data-ex-why": "", role: "alert" },
              icon(),
              at.failed,
              button("data-ex-why-close", "ปิด", () => ((at.failed = null), draw())),
            ),
        ),
        ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc"].map((codec) =>
          h("div", { "data-ex-codec": codec }, exesOf(codec).map(exeRow)),
        ),
      ),
    );
  }
  Object.assign(P, { settingsPage });
}
