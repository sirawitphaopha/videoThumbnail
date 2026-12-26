// ห้องลองค่าของ Rust จำลอง lab_scenes lab_run lab_stop ส่งผลทีละช่อง ล้มบางช่อง หยุดกลางทาง (แผน encode ชั้น 4.2 · รูปคำตอบอยู่ต้นไฟล์ 4.2-ตัวตรวจ.md)
// ต่อบนหน้า encode จำลอง (check-encode/sim.mjs) หลัง simScore · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// สั่งจากหน้าเว็บทาง window.__enc
//   labRuns ทุกครั้งที่ลอง [{ ask, cells, state }] · labHold = "20" ค้างที่ค่านี้จนกว่าจะเป็น null · labMs ต่อหนึ่งระดับ
//   labFail = { 20: "เหตุผล" } ระดับนี้ล้ม · labScoreFail = { vmaf: "เหตุผล" } แบบนี้วัดไม่ได้ · labRefuse = { kind, title, detail } เริ่มไม่ได้ · labScenesFail = "เหตุผล"
//   labFiles ไฟล์ลองที่ยังไม่ถูกลบ · labAbout(ที่อยู่ภาพ) ภาพนั้นของค่าไหน ฉากไหน เฟรมไหน · labGone เลขงานที่ลบไฟล์แล้ว
export function simLab(S) {
  const MOST = 5,
    LONG = 4,
    ROOT = "C:\\ข้อมูลโปรแกรม\\tmp\\lab",
    WHERE = { dark: [0.14, "มืด"], fast: [0.47, "เคลื่อนไหวเร็ว"], flat: [0.79, "ไล่สีเรียบ"], saved: [0, "ที่จำไว้"] },
    wait = (ms) => new Promise((go) => setTimeout(go, ms)),
    round = (v) => Math.round(v * 1e6) / 1e6;
  Object.assign(S, { labRuns: [], labFiles: new Map(), labGone: [] });

  /** ค่าอื่นที่ไม่ใช่ crf ได้เลขประจำตัว เปลี่ยนค่าแล้วคะแนนกับขนาดต้องเปลี่ยนตาม */
  const mixed = (S.labMixed = (text) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) / 97);
  const lossOf = ({ job, value, vary }) =>
    vary.field === "rate.crf" ? job.spec.video.rate.crf : job.spec.video.rate.crf + (mixed(value) - 0.5) * 6;

  /** ใส่ค่าลงงานแบบที่ Rust ทำ */
  function withValue(job, vary, value) {
    const next = structuredClone(job),
      { video } = next.spec;
    if (vary.exe) video.exe = value;
    else if (vary.field.startsWith("params.")) {
      const name = vary.field.slice(7);
      if (value === "") delete video.params[name];
      else video.params[name] = value;
    } else if (vary.field.startsWith("rate.")) {
      const name = vary.field.slice(5);
      video.rate[name] = Number(value);
      video.rate.mode = { crf: "crf", kbps: "bitrate", sizeMb: "size" }[name] ?? video.rate.mode;
    } else video[vary.field] = vary.field === "bits" ? Number(value) : value;
    return next;
  }

  function sizeOf(job, src, vary, value) {
    const got = S.guess(job, src),
      share = vary.field === "rate.crf" || vary.field === "rate.kbps" ? 1 : 0.86 + mixed(value) * 0.28,
      times = (n) => Math.round(n * share);
    return {
      whole: { bytes: times(got.bytes), low: times(got.low), high: times(got.high) },
      seconds: round(got.seconds * (2 - share)),
      fps: round(got.fps / (2 - share)),
    };
  }

  const running = new Map();
  /** รอแบบที่กดหยุดได้ */
  async function breathe(run, ms, value) {
    for (const end = Date.now() + ms; Date.now() < end || S.labHold === value; await wait(8)) if (run.stop) return;
  }

  async function level(run, value, n) {
    const { ask, base, src } = run,
      { vary, scenes, scores, path } = ask,
      cell = { value, state: "work", bytes: 0, whole: null, seconds: 0, fps: 0, scores: [], shots: [], why: "" },
      tell = (change = {}) => {
        Object.assign(cell, change);
        run.cells = run.cells.map((c) => (c.value === value ? structuredClone(cell) : c));
        window.__emit("lab-cell", { id: ask.id, cell: structuredClone(cell) });
      },
      say = (phase, share) =>
        window.__emit("venc-progress", {
          id: ask.id,
          step: {
            phase,
            pct: ((n + share) / run.cells.length) * 100,
            eta: Math.round((run.cells.length - n) * 2),
            fps: 31.4,
            bytes: 0,
          },
        });
    tell();
    for (const [i, scene] of scenes.entries()) {
      say(`กำลังลองค่า ${value || "ตัวที่แนบ"} ฉาก${WHERE[scene.why]?.[1] ?? ""}`, (i / scenes.length) * 0.7);
      await breathe(run, (S.labMs * 0.7) / scenes.length, value);
      if (run.stop) return tell({ state: "stop" });
    }
    const job = withValue(base, vary, value),
      blocks = S.problems(job, src).filter((p) => p.block),
      why = S.labFail[value] ?? blocks[0]?.text;
    if (why) return tell({ state: "fail", why });
    const made = sizeOf(job, src, vary, value),
      { fps, width, height } = src.video,
      seconds = scenes.reduce((sum, s) => sum + s.to - s.from, 0),
      loss = lossOf({ job, value, vary });
    const shots = scenes.map((scene, i) => {
      const file = `${ROOT}\\${ask.id}\\${n}-${i}.mkv`,
        inside = Math.round(((scene.to - scene.from) / 2) * fps),
        frame = Math.round(scene.from * fps) + inside;
      S.labFiles.set(file, { path: file, id: ask.id, value, vary, scene, src: path, loss });
      return {
        path: file,
        file: S.labPicture(value, i, frame, { width, height }),
        frame: inside,
        pts: round(inside / fps),
        type: "P",
        width,
        height,
        shown: { width, height },
        notes: [],
      };
    });
    tell({ ...made, bytes: Math.round((made.whole.bytes / src.duration) * seconds * 0.93), shots });
    for (const [i, kind] of scores.entries()) {
      say(`กำลังวัดคะแนนของค่า ${value || "ตัวที่แนบ"}`, 0.7 + (i / scores.length) * 0.3);
      await breathe(run, (S.labMs * 0.3) / scores.length);
      if (run.stop) return tell({ state: "stop" });
      const times = scenes.flatMap((s) =>
        Array.from({ length: Math.round((s.to - s.from) * fps) }, (_, k) => s.from + k / fps),
      );
      cell.scores.push(S.labScoreFail[kind] ? S.noScore(kind, S.labScoreFail[kind]) : S.scoreAt(kind, loss, times, []));
    }
    tell({ state: "done" });
  }

  const bad = (title, ...detail) => S.fail("other", title, detail);
  /** เหตุที่เริ่มไม่ได้ */
  function refuse({ id, vary, scenes }) {
    const values = vary.exe ?? vary.values;
    if (running.has(id)) return bad("งานนี้กำลังทำอยู่");
    if (!values?.length || values.length > MOST) return bad(`ลองได้ครั้งละ 1 ถึง ${MOST} ค่า`);
    if (new Set(values).size !== values.length) return bad("มีค่าที่ซ้ำกัน");
    if (!scenes.length) return bad("ยังไม่ได้เลือกฉาก");
    return S.labRefuse;
  }

  const commands = {
    lab_scenes: async ({ path, cut }) => {
      await wait(S.labScenesMs);
      if (S.labScenesFail) throw S.fail("badsource", "หาฉากให้ไม่ได้", [S.labScenesFail]);
      const { duration: all, video } = S.readSource(path),
        [begin, end] = cut ?? [0, all],
        duration = end - begin,
        whole = (at) => round(Math.round((begin + at) * video.fps) / video.fps),
        kinds = ["dark", "fast", "flat"].slice(0, Math.max(1, Math.min(3, Math.floor(duration / LONG))));
      return kinds.map((why) => {
        const from = whole(Math.min(WHERE[why][0] * duration, Math.max(0, duration - LONG)));
        return { why, from, to: whole(Math.min(duration, from + LONG)), name: "", note: S.labNotes[why] ?? "" };
      });
    },
    lab_run: async (ask) => {
      const why = refuse(ask);
      if (why) throw why;
      const { id, path, spec, vary, job } = ask,
        blank = { src: path, outDir: "", name: "", tracks: [], cut: null, crop: null, burn: null, zones: [] },
        blankCell = { state: "wait", bytes: 0, whole: null, seconds: 0, fps: 0, scores: [], shots: [], why: "" },
        values = vary.exe ?? vary.values,
        run = {
          ask,
          stop: false,
          state: "work",
          src: S.readSource(path),
          base: { ...blank, ...job, spec: S.fullSpec(spec) },
          cells: values.map((value) => ({ value, ...structuredClone(blankCell) })),
        };
      S.labRuns.push(run);
      running.set(id, run);
      try {
        for (const [n, value] of values.entries()) {
          if (!run.stop) await level(run, value, n);
          if (run.stop) break;
        }
      } finally {
        running.delete(id);
        if (run.clear) clear(id);
      }
      run.state = run.stop ? "stop" : "done";
      if (run.stop) throw S.fail("cancelled", "หยุดแล้ว", ["ผลของค่าที่ลองเสร็จแล้วยังอยู่", "ไฟล์หนังไม่ถูกแตะ"]);
      return run.cells;
    },
    lab_stop: (a) => {
      S.scoreCommands.lab_stop(a);
      const run = running.get(a.id);
      if (run) Object.assign(run, { stop: true, clear: !!a.clear });
      else if (a.clear) clear(a.id);
    },
    cmp_score: S.scoreCommands.cmp_score,
  };
  function clear(id) {
    for (const [path, f] of S.labFiles) if (f.id === id) S.labFiles.delete(path);
    S.labGone.push(id);
  }
  for (const [name, run] of Object.entries(commands))
    S.commands[name] = async (a = {}) => {
      if (S.fails[name]) throw S.fails[name];
      return run(a);
    };
}
