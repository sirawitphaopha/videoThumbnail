// ตรรกะของห้องลองค่าในหน้าตัวแทน เปิด ลอง หยุด ใช้ ปิด ไปหน้าเทียบ (stand-in-page.mjs) หน้าตาอยู่ stand-in-room.mjs · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function standInLab(P) {
  const { at, invoke, draw, fields } = P;
  let serial = 0;
  P.lab = null;
  const infoOf = (field) => fields.find((f) => (f.bind ?? `params.${f.name}`) === field),
    exesOf = () => [{ id: "", name: "ffmpeg", version: "9.1" }, ...(at.settings.encode?.exes ?? [])];

  /** ค่าตั้งต้น ค่าที่ใช้อยู่กับข้างเคียง */
  function firstValues(field, now) {
    if (field === "exe") return exesOf().map((e) => e.id);
    const f = infoOf(field);
    if (f.choices) return now ? [now] : [];
    const mid = Number(now || f.def),
      step = field === "rate.crf" ? 2 : f.step;
    return [-2, -1, 0, 1, 2]
      .map((n) => mid + n * step)
      .filter((v) => v >= f.min && v <= f.max)
      .map(String);
  }
  P.openLab = async ({ field, name, item, video, set, read }) => {
    const lab = {
      field,
      name,
      item,
      video,
      set,
      values: firstValues(field, read(video, field)),
      kinds: ["ssimulacra2"],
      scenes: [],
      state: "idle",
      cells: [],
      id: null,
      step: "",
      why: "",
      noScene: "กำลังหาฉากให้",
    };
    P.lab = lab;
    draw();
    try {
      lab.scenes = await invoke("lab_scenes", { path: item.job.src });
      lab.noScene = "";
    } catch (e) {
      lab.noScene = `ยังไม่มีฉากให้ลอง ${[e.title, ...e.detail].join(" ")}`;
      lab.why = lab.noScene;
    }
    lab.saved = ((await invoke("scene_list", { movie: null, path: item.job.src }))?.items ?? []).slice(0, 5);
    draw();
  };

  /** กดเริ่มไม่ได้เพราะอะไร */
  function stuck({ values, field, noScene, state }) {
    const f = infoOf(field),
      list = values.filter((v) => v !== "" || field === "exe");
    if (state === "work") return "กำลังลองอยู่ กดหยุดก่อนถ้าจะลองใหม่";
    if (noScene) return noScene;
    if (!list.length) return "ยังไม่ได้ใส่ค่าที่จะลอง";
    if (new Set(list).size !== list.length) return "มีค่าที่ซ้ำกัน";
    if (
      f &&
      !f.choices &&
      list.some((v) => !(Number(v) >= f.min && Number(v) <= f.max) || (f.step === 1 && Number(v) % 1))
    )
      return `${f.name} ใส่ได้ ${f.range}`;
    return "";
  }
  async function go() {
    const { lab } = P,
      values = lab.values.filter((v) => v !== "" || lab.field === "exe"),
      vary = lab.field === "exe" ? { exe: values } : { field: lab.field, values },
      id = `lab-${Date.now()}-${++serial}`;
    Object.assign(lab, { id, state: "work", why: "", step: "กำลังเริ่มลอง" });
    lab.cells = values.map((value) => ({ value, state: "wait", scores: [], shots: [], why: "" }));
    draw();
    const { job } = lab.item,
      spec = { ...job.spec, video: lab.video };
    try {
      const cells = await invoke("lab_run", {
        id,
        path: job.src,
        spec,
        vary,
        scenes: lab.scenes,
        scores: lab.kinds,
        job,
      });
      if (lab.id === id) Object.assign(lab, { cells, state: "done" });
    } catch (e) {
      if (lab.id !== id) return;
      if (e.kind === "cancelled") lab.state = "stop";
      else Object.assign(lab, { state: "idle", cells: [], why: [e.title, ...e.detail].join(" ") });
      for (const c of lab.cells) if (c.state === "wait" || c.state === "work") c.state = "stop";
    }
    lab.step = "";
    draw();
  }
  P.hears.push((name, payload) => {
    const { lab } = P;
    if (!lab || payload?.id !== lab.id || lab.state !== "work") return;
    if (name === "lab-cell") lab.cells = lab.cells.map((c) => (c.value === payload.cell.value ? payload.cell : c));
    else if (name === "venc-progress") lab.step = payload.step.phase;
    else return;
    draw();
  });
  function close() {
    const { lab } = P;
    if (!lab || at.page !== "encode") return false;
    if (lab.id) void invoke("lab_stop", { id: lab.id, clear: true });
    P.lab = null;
    draw();
    return true;
  }
  P.escape.unshift(close);
  function use(value) {
    const { set } = P.lab;
    close();
    set(value);
  }
  /** ต้นฉบับ ระดับที่กด และระดับที่เสร็จแล้วที่ใกล้สุดอีกสอง */
  function compare(value, n) {
    const { lab } = P,
      done = lab.cells.filter((c) => c.shots.length),
      here = done.findIndex((c) => c.value === value),
      near = done
        .map((c, i) => [Math.abs(i - here), i, c])
        .sort((a, b) => a[0] - b[0])
        .slice(0, 3)
        .sort((a, b) => a[1] - b[1]),
      files = [lab.item.job.src, ...near.map(([, , c]) => c.shots[n].path)];
    P.openCompare(
      { files: files.map((path) => ({ path })), at: lab.scenes[n].from + done[here].shots[n].pts },
      done[here].shots[n].path,
    );
  }
  P.room = { infoOf, exesOf, stuck, go, close, use, compare };
}
