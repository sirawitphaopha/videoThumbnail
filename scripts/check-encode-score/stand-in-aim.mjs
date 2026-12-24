// คิวกับการหา crf ของหน้าตัวแทน (stand-in.mjs) · รันในหน้าเว็บหลัง standInEncode ห้ามอ้างของข้างนอก หน้าตาอยู่ stand-in-score.mjs
// ผลของแต่ละเรื่องจำคู่กับงานที่ใช้หา งานเปลี่ยนแล้วผลนั้นเป็นของเก่า
export function standInAim(P) {
  const { invoke, draw } = P,
    begin = P.start;
  const A = (P.aim = { items: [], codecs: [], picked: [], runs: new Map(), steps: new Map(), rounds: new Map() });
  let serial = 0,
    /** ค่าของไฟล์ที่จะเพิ่ม ใช้ตอนคิวว่าง */
    blank = null;
  P.start = async () => {
    await begin();
    A.items = (await invoke("venc_queue")).items;
    A.codecs = (await invoke("venc_codecs")).codecs;
    blank = (await invoke("venc_presets")).find((p) => p.id === "matroska-h265-hq").spec;
  };
  A.targets = () => A.items.filter((i) => !A.picked.length || A.picked.includes(i.id));
  A.spec = () => A.targets()[0]?.job.spec ?? blank;
  A.codec = () => A.codecs.find((c) => c.id === A.spec().video.encoder);
  const withRate = (spec, patch) => ({ ...spec, video: { ...spec.video, rate: { ...spec.video.rate, ...patch } } });
  A.set = async (patch) => {
    if (!A.items.length) {
      blank = withRate(blank, patch);
      return draw();
    }
    for (const i of A.targets()) await invoke("venc_queue_set", { ids: [i.id], spec: withRate(i.job.spec, patch) });
  };

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** สภาพของกล่องผลสำหรับเรื่องนี้ */
  A.view = (item) => {
    const run = A.runs.get(item.id);
    if (!run)
      return item.found ? { state: item.found.crf === null ? "cannot" : "done", found: item.found } : { state: "idle" };
    if (run.state !== "work" && !same(run.job, item.job)) return { state: "old" };
    return run;
  };
  A.blocked = () => {
    const list = A.targets();
    if (!list.length) return "เพิ่มไฟล์เข้าคิวก่อน จึงลองหา crf ได้";
    if (list.length > 1) return "ลองหาได้ทีละเรื่อง เลือกเรื่องเดียวก่อน ในคิวหาให้เองทุกเรื่องอยู่แล้ว";
    if (["work", "done"].includes(list[0].state)) return "เรื่องนี้กำลังแปลงหรือแปลงเสร็จแล้ว";
    return "";
  };
  A.find = async () => {
    const [item] = A.targets(),
      run = {
        id: item.id,
        turn: ++serial,
        state: "work",
        job: structuredClone(item.job),
        rounds: [],
        step: "กำลังเริ่มหา",
      };
    A.runs.set(item.id, run);
    draw();
    const end = (more) => {
      if (A.runs.get(item.id)?.turn !== run.turn) return;
      Object.assign(run, more, { step: "" });
      draw();
    };
    try {
      const found = await invoke("venc_find_crf", { id: item.id, job: item.job });
      end({ state: found.crf === null ? "cannot" : "done", found });
    } catch (e) {
      if (e.kind === "cancelled") end({ state: "stop" });
      else end({ state: "fail", why: [e.title, ...e.detail].join(" ") });
    }
  };
  A.stop = () => invoke("venc_stop", { id: A.targets()[0].id });
  A.use = (crf) => A.set({ mode: "crf", crf });

  P.hears.push((name, payload) => {
    if (name === "venc-queue") A.items = payload.items;
    else if (name === "venc-progress") {
      A.steps.set(payload.id, payload.step);
      const run = A.runs.get(payload.id);
      if (run?.state === "work") run.step = payload.step.phase;
    } else if (name === "crf-round") {
      A.rounds.set(payload.id, payload.rounds);
      const run = A.runs.get(payload.id);
      if (run?.state === "work") run.rounds = payload.rounds;
    } else return;
    draw();
  });
}
