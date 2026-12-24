// คำสั่งตัด รวม และรายการเสมือนของ Rust จำลอง (ข้อตกลง 2.5 หัวข้อ 1 ถึง 3) · รันในหน้าเว็บหลัง Rust จำลองของฉากกับ encode ห้ามอ้างของข้างนอก
// ผลอยู่ที่ window.__join · จดรายการเสมือนลง localStorage แทน scenes.json โหลดหน้าใหม่จึงเท่ากับปิดแล้วเปิดโปรแกรม

export function simJoin(S, film, names) {
  const KEY = "sim-scene-lists",
    CURVES = ["tri", "qsin", "hsin", "esin", "log", "exp", "par", "cub", "squ", "cbr", "nofade"],
    scenes = window.__scene,
    enc = window.__enc,
    sleep = (ms) => new Promise((go) => setTimeout(go, ms)),
    fileName = (path) => path.split("\\").pop(),
    store = () => localStorage.setItem(KEY, JSON.stringify(lists)),
    /** ไฟล์บนดิสก์จำลอง ที่อยู่ → { frames, bytes } */
    disk = new Map();
  let lists = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? S.lists,
    /** งานที่ทำอยู่ ทำได้ทีละงาน */
    busy = null;

  const find = (id) => {
      const s = scenes.list().find((x) => x.id === id);
      if (!s) throw "หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว";
      return s;
    },
    filmOf = (s) => S.films.find((f) => f.path === s.file.path) ?? S.films[0],
    traitsOf = (s) => ({ ...filmOf(s).traits, ...S.odd[s.id] }),
    here = (s) => !S.lost.includes(s.file.path);
  /** แก้ฉากโดยไม่ผ่านคำสั่ง · load วางกลับได้ครบทุกช่องและส่งเหตุการณ์ scenes ให้ */
  const patch = (id, change) =>
    scenes.load(
      scenes.list().map((s) => ({
        key: s.id,
        a: s.frames[0],
        b: s.frames[1] + 1,
        path: s.file.path,
        ...s,
        ...(s.id === id && change),
      })),
    );
  const keyBefore = ({ keyEvery, keys }, frame) =>
    Math.max(Math.floor(frame / keyEvery) * keyEvery, ...keys.filter((k) => k <= frame));

  /** ตัดแบบไม่เข้ารหัสใหม่แล้วจะได้อะไร · frames คือเฟรมที่จะอยู่ในไฟล์ */
  function planOf(s) {
    const [a, b] = s.frames,
      key = keyBefore(filmOf(s), a),
      // เฟรม B อ้างถึงเฟรมหลังมัน จบกลางกลุ่มไม่ได้ ปลายเลื่อนไปจุดที่ตัดได้
      late = S.late[s.id] ?? 0,
      no = (why) => ({ start: s.from, early: 0, end: s.to, frames: b - a + 1, ok: false, why });
    if (!here(s)) return no(`หาไฟล์หนังไม่เจอ ${fileName(s.file.path)}`);
    if (S.noCopy.includes(s.id)) return no("หนังช่วงนี้ไม่มีคีย์เฟรมให้เริ่ม ตัดแบบไม่เข้ารหัสใหม่ไม่ได้");
    return {
      start: key / film.fps,
      early: (a - key) / film.fps,
      end: s.to + late / film.fps,
      frames: b - key + 1 + late,
      ok: true,
      why: "",
    };
  }
  /** ทุกข้อที่ไม่ตรงกับฉากแรก ไม่ใช่ข้อแรกข้อเดียว */
  const differ = (first, own) =>
    Object.keys(names)
      .filter((k) => first[k] !== own[k])
      .map((k) => (k === "head" ? `${names[k]}ไม่ตรงกับฉากแรก` : `${names[k]}เป็น ${own[k]} ฉากแรกเป็น ${first[k]}`));
  function joinPlanOf(ids) {
    const list = ids.map(find),
      plans = list.map(planOf),
      first = traitsOf(list[0]),
      why = list.flatMap((s, i) =>
        (plans[i].ok ? differ(first, traitsOf(s)) : [plans[i].why]).map((text) => ({ id: s.id, text })),
      ),
      frames = plans.reduce((n, p) => n + p.frames, 0);
    return { ok: !why.length, why, frames, seconds: frames / film.fps };
  }

  const gate = async (cmd, { id, ids }) => {
    const held = () => S.wait[cmd] === true || (S.wait[cmd] && [id, ...(ids ?? [])].includes(S.wait[cmd]));
    while (held()) await sleep(15);
  };
  /** งานที่มีความคืบหน้า · หยุดหรือล้มแล้วไม่มีไฟล์ค้าง */
  async function work(id, finish) {
    if (busy) throw "กำลังตัดหรือรวมฉากอื่นอยู่ รอให้เสร็จหรือหยุดก่อน";
    const job = (busy = { id, stop: false });
    S.temp = "D:\\ภาพเฟรม\\.กำลังทำ.mkv";
    try {
      for (let i = 1; i <= S.steps; i++) {
        await sleep(S.stepMs);
        while (S.hold !== null && i / S.steps > S.hold && !job.stop) await sleep(15);
        if (job.stop) throw "หยุดแล้ว";
        if (S.vanish !== null && i / S.steps >= S.vanish)
          throw "อ่านไฟล์หนังต่อไม่ได้ ไฟล์อาจถูกย้ายหรือไดรฟ์ถูกถอด ไฟล์ที่ทำค้างลบแล้ว";
        window.__emit("scene-progress", { id, done: i / S.steps });
      }
      return finish();
    } finally {
      S.temp = null;
      busy = null;
    }
  }
  const put = (dir, stem, frames) => {
    let path = `${dir}\\${stem}.mkv`;
    for (let n = 2; disk.has(path); n++) path = `${dir}\\${stem} (${n}).mkv`;
    const made = { path, bytes: 40_000 + frames * 21_000, frames };
    disk.set(path, made);
    return made;
  };
  /** เข้าคิวจริงของ Rust จำลองหน้า encode ไปดูที่หน้านั้นต่อได้ */
  const queue = (files, job, title) => {
    if (!job?.spec?.video?.encoder) throw "ไม่ได้ส่งค่าที่จะใช้เข้ารหัส";
    enc.commands.venc_queue_add({
      files: files.map((f) => ({ ...f, title })),
      spec: job.spec,
      preset: "",
      presetName: "",
    });
    return null;
  };

  const commands = {
    scene_cut_plan: ({ ids }) => ids.map((id) => planOf(find(id))),
    scene_join_plan: ({ ids }) => joinPlanOf(ids),
    scene_cut: ({ id, copy, job }) => {
      const s = find(id),
        plan = planOf(s),
        title = `${s.title} ${s.name || `ฉาก ${s.frames[0]}`}`;
      if (!here(s) || (copy && !plan.ok)) throw plan.why;
      if (!copy) return queue([{ path: s.file.path, movie: s.movie, adult: s.adult, cut: job?.cut }], job, title);
      return work(id, () => {
        const { path, bytes } = put("D:\\ภาพเฟรม", title, plan.frames),
          first = Math.round(plan.start * film.fps),
          made = {
            path,
            copy: true,
            from: plan.start,
            to: plan.end,
            frames: [first, first + plan.frames - 1],
            bytes,
            at: Date.now(),
          };
        patch(id, { files: [...(s.files ?? []), made] });
        return made;
      });
    },
    scene_join: ({ ids, copy, job, joins, name }) => {
      const plan = joinPlanOf(ids),
        list = ids.map(find),
        away = list.find((s) => !here(s));
      if (away) throw planOf(away).why;
      if (!name?.trim()) throw "ยังไม่ได้ตั้งชื่อไฟล์";
      if (!copy) {
        if (joins?.length !== ids.length - 1) throw `รอยต่อต้องมี ${ids.length - 1} จุด`;
        if (joins.some((j) => !(j.fade >= 0 && j.fade <= 10) || !CURVES.includes(j.curve))) throw "ค่าเสียงรอยต่อไม่ถูกต้อง";
        return queue([{ path: list[0].file.path, adult: list[0].adult }], job, name);
      }
      if (!plan.ok) throw plan.why.map((w) => w.text).join(" ");
      return work(null, () => {
        const made = put("D:\\Medikammer Encode", name.trim(), plan.frames);
        enc.shelfList().unshift(
          enc.shelfItem({
            key: `join${disk.size}`,
            title: name.trim(),
            adult: list[0].adult,
            path: made.path,
            size: made.bytes,
            duration: plan.seconds,
          }),
        );
        window.__emit("venc-shelf", null);
        return { ...made, seconds: plan.seconds };
      });
    },
    scene_stop: () => {
      if (busy) busy.stop = true;
      return null;
    },
    scene_lists: () => lists,
    scene_list_save: ({ list }) => {
      if (!list.name?.trim()) throw "ยังไม่ได้ตั้งชื่อรายการ";
      if (list.joins.length !== Math.max(0, list.scenes.length - 1)) throw "จำนวนรอยต่อไม่ตรงกับจำนวนฉาก";
      const kept = { ...list, id: list.id || `list-${lists.length + 1}`, made: list.made || Date.now() };
      lists = lists.some((l) => l.id === kept.id) ? lists.map((l) => (l.id === kept.id ? kept : l)) : [kept, ...lists];
      store();
      window.__emit("scenes", null);
      return kept;
    },
    scene_list_remove: ({ id }) => {
      const gone = lists.find((l) => l.id === id);
      if (!gone) throw "หารายการนี้ไม่เจอ อาจถูกลบไปแล้ว";
      lists = lists.filter((l) => l !== gone);
      store();
      window.__emit("scenes", null);
      return gone;
    },
  };
  window.__simMore = {
    ...window.__simMore,
    ...Object.fromEntries(
      Object.entries(commands).map(([cmd, run]) => [
        cmd,
        async (args) => {
          await gate(cmd, args);
          return run(args);
        },
      ]),
    ),
  };

  /** เติมช่องของชั้นนี้ให้คำตอบของ Rust จำลองเดิม */
  const dressed = (s) => ({ files: [], ...s, here: s.here && here(s) });
  const after = {
    scene_list: (got) => ({ ...got, items: got.items.map(dressed) }),
    scene_add: dressed,
    scene_set: dressed,
    scene_remove: (gone, { trash }) => {
      if (trash)
        for (const f of gone.flatMap((s) => s.files ?? [])) {
          disk.delete(f.path);
          S.trash.push(f.path);
        }
      return gone.map(dressed);
    },
  };
  const own = Object.getOwnPropertyDescriptor(window, "__TAURI_INTERNALS__");
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    configurable: true,
    get: own.get,
    set(bridge) {
      window.__simBelow?.set(bridge);
      own.set(bridge);
      const { invoke } = bridge;
      bridge.invoke = async (cmd, args) => {
        const got = await invoke(cmd, args);
        return after[cmd] ? after[cmd](got, args) : got;
      };
    },
  });

  Object.assign(S, {
    temp: null,
    trash: [],
    /** คำตอบที่ถูก คิดจากฉากตอนนี้ ไม่ผ่านคำสั่ง ตัวตรวจใช้เทียบกับที่ขึ้นบนจอ */
    truth: (id) => planOf(find(id)),
    joinTruth: joinPlanOf,
    lists: () => structuredClone(lists),
    disk: () => [...disk.values()],
  });
  window.__join = S;
}
