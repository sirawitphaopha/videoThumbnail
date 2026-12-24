// หน้า encode ของหน้าตัวแทน คิว ข้อขัดกันก่อนเริ่ม และผลที่เสร็จ (stand-in-page.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function standInEncode(P) {
  const { at, h, icon, button, invoke, draw, refresh, defaultOf } = P;
  async function addFile() {
    const picked = await invoke("plugin:dialog|open");
    if (!picked) return;
    const preset = (await invoke("venc_presets")).find((p) => p.id === "matroska-h265-hq"),
      { spec } = preset;
    spec.video.exe = defaultOf(spec.video.encoder);
    await invoke("venc_queue_add", {
      files: [picked].flat().map((path) => ({ path })),
      spec,
      preset: preset.id,
      presetName: preset.name,
    });
  }
  async function lookProblems() {
    const items = at.queue.items.filter((i) => i.state === "wait" && i.source);
    const lists = await Promise.all(items.map((i) => invoke("venc_check", { job: i.job })));
    at.problems = lists.flat();
    draw();
  }
  const start = () =>
    invoke("venc_queue_start").catch((e) => {
      at.refused = [e.title, ...e.detail].join(" ");
      draw();
    });
  function encodePage() {
    const { encode } = at.settings,
      stuck = (at.problems ?? []).some((p) => p.block),
      done = at.queue.items.find((i) => i.id === at.picked && i.result);
    return h(
      "main",
      { "data-encodepage": "" },
      h(
        "div",
        { class: "line" },
        button("data-enc-add", "เพิ่มไฟล์", addFile),
        h("span", { "data-enc-preset": "" }, h("button", { type: "button", class: "dd" }, icon(), "Matroska H.265 HQ")),
        button("data-enc-adv", "ตั้งค่าละเอียด", () => P.openAdv()),
        button("data-enc-jobs-more", "ทำพร้อมกันเพิ่ม", async () => {
          await invoke("set_settings", { patch: { encode: { ...encode, jobs: encode.jobs + 1 } } });
          await refresh();
        }),
        button("data-enc-start", "เริ่ม", start, { "aria-disabled": stuck ? "true" : null }),
      ),
      at.queue.items.map((i) =>
        h(
          "div",
          { "data-enc-row": i.id, "data-state": i.state },
          h("span", { "data-enc-title": "", onclick: () => ((at.picked = i.id), draw()) }, i.title),
        ),
      ),
      (at.problems ?? []).length > 0 &&
        h(
          "ul",
          { "data-enc-problems": "" },
          at.problems.map((p) => h("li", { "data-enc-problem": "", "data-block": p.block }, icon(), p.text)),
        ),
      done && h("p", { "data-enc-encoder": "" }, icon(), done.result.encoder),
    );
  }
  Object.assign(P, { encodePage, lookProblems });
}
