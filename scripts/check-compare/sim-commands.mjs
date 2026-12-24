// คำสั่ง cmp_* ของ Rust จำลอง ครบทุกตัวในข้อตกลง 4.1 หัวข้อ 2 (แผน encode ชั้น 4.1) · รันในหน้าเว็บหลัง simDraw ห้ามอ้างของข้างนอก
// คิดเวลาแบบเดียวกับของจริง เวลาในไฟล์ + offset = เวลาของต้นฉบับ · offset ในชุดผิด ภาพที่ได้ก็เป็นคนละเฟรมให้เห็น
export function simCommands(S) {
  const SETS = "sim-compares",
    OFFSETS = "sim-cmp-offsets",
    keep = (key, value) => localStorage.setItem(key, JSON.stringify(value)),
    load = (key, or) => JSON.parse(localStorage.getItem(key)) ?? or,
    sleep = (ms) => new Promise((go) => setTimeout(go, ms)),
    stopped = () => ({ kind: "cancelled", title: "หยุดแล้ว", detail: [] }),
    /** ลำดับสีของไฟล์ คงเดิมทุกครั้ง ไม่ว่าอยู่ช่องไหนของหน้า */
    order = S.files.map((f) => f.path);
  let next = 1;

  const fileAt = (path) => {
    const f = S.files.find((x) => x.path === path);
    if (!f || S.gone.includes(path)) throw `หาไฟล์ไม่เจอ อาจถูกย้ายหรือลบ ${path}`;
    if (f.broken) throw f.broken;
    return f;
  };
  const truthOf = (f) => f.truth ?? 0,
    lengthOf = (f) => f.seconds ?? S.seconds - truthOf(f);
  const answer = (f) => {
    const kept = load(OFFSETS, {})[f.path],
      { path, id, label, kind, facts } = f;
    return { path, id, label, kind, offset: f.offset ?? 0, sure: f.sure, facts, ...kept };
  };
  /** บิตเรตสูงสุดของความละเอียดสูงสุด */
  const guess = (files) =>
    [...files].sort(
      (a, b) => b.facts.width * b.facts.height - a.facts.width * a.facts.height || b.facts.kbps - a.facts.kbps,
    )[0]?.path ?? "";

  /** ภาพถูกปรับให้กว้างเท่าต้นฉบับ สัดส่วนเดิม */
  const shownOf = ({ facts }, base) => ({
    width: base.facts.width,
    height: Math.round((facts.height * base.facts.width) / facts.width),
  });
  const size = ({ width, height }) => `${width} × ${height}`;
  function notesOf(f, base, shown) {
    const { facts } = f,
      out = [];
    if (facts.width !== shown.width)
      out.push(
        `${facts.width < shown.width ? "ขยาย" : "ย่อ"}จาก ${size(facts)} เป็น ${size(shown)} ด้วย lanczos ให้เท่าต้นฉบับ`,
      );
    if (shown.height !== base.facts.height)
      out.push(`ภาพสูงไม่เท่าต้นฉบับ ${size(shown)} กับ ${size(base.facts)} วางกลางตรงกัน`);
    if (f.fake) out.push("ป้ายของไฟล์บอกว่าเป็น HDR แต่ภาพข้างในเป็นช่วงธรรมดา จึงไม่ได้แปลง");
    else if (facts.hdr) out.push(`แปลงจาก ${facts.hdr} เป็นภาพธรรมดาด้วยสูตรเดียวกันทุกไฟล์`);
    return out;
  }
  const typeOf = (f, frame) => {
    if (S.types[f.path]) return S.types[f.path];
    const n = frame + order.indexOf(f.path);
    return n % 48 === 0 ? "I" : n % 4 === 0 ? "P" : "B";
  };

  async function shoot(set, at, path) {
    const f = fileAt(path),
      mine = set.files.find((x) => x.path === path),
      base = fileAt(set.base || guess(set.files));
    if (!mine) throw "ไฟล์นี้ไม่ได้อยู่ในชุดที่เทียบ";
    const time = at - mine.offset,
      frame = Math.round(time * f.facts.fps);
    if (frame < 0 || time >= lengthOf(f)) throw `เวลานี้อยู่นอกช่วงของไฟล์ ${f.label}`;
    const shown = shownOf(f, base),
      pts = frame / f.facts.fps;
    return {
      path,
      file: await S.picture({
        w: shown.width,
        h: shown.height,
        wide: base.facts.width,
        frame: Math.round((pts + truthOf(f)) * base.facts.fps),
        fps: base.facts.fps,
        file: order.indexOf(path),
        coarse: f.coarse,
      }),
      frame,
      pts,
      type: typeOf(f, frame),
      width: f.facts.width,
      height: f.facts.height,
      shown,
      notes: notesOf(f, base, shown),
    };
  }
  /** คำขอของไฟล์เดียวกันที่ยังไม่ได้ตอบ คำขอใหม่ยกเลิกของเก่า */
  const waiting = new Map();
  const slowOf = (path, at) =>
    S.slow.find((x) => (!x.path || x.path === path) && (x.at === undefined || Math.abs(x.at - at) < 1e-6))?.ms;

  const commands = {
    cmp_open: async ({ paths }) => {
      await sleep(S.openMs);
      const files = [],
        notes = [];
      for (const path of paths)
        try {
          files.push(answer(fileAt(path)));
        } catch (e) {
          notes.push(`เปิด ${path.split("\\").pop()} ไม่ได้ ${e}`);
        }
      return { files, base: guess(files), notes };
    },
    cmp_pick: async ({ base, dark, bright, fast, likes }) => {
      await sleep(S.pickMs);
      const { fps } = fileAt(base).facts,
        want = { dark, bright, fast },
        out = likes.map((at) => ({ at, why: "like" })),
        far = ({ at }) => out.every((x) => Math.abs(x.at - at) >= S.seconds * 0.02);
      for (const [why, count] of Object.entries(want))
        for (let n = 0, left = count; left && n * 36 < S.seconds; n++) {
          const one = { at: Math.round((n * 36 + 11.3) * fps) / fps, why };
          if (S.sceneOf(one.at).kind !== why || !far(one)) continue;
          out.push(one);
          left--;
        }
      return out.sort((a, b) => a.at - b.at);
    },
    cmp_match: async ({ base, path }) => {
      await sleep(S.matchMs);
      const [a, f] = [fileAt(base), fileAt(path)];
      if (f.never) return { offset: 0, score: 0.31, sure: "none", why: "ลองสามจุดในเรื่องได้ระยะไม่ตรงกัน อาจเป็นคนละเรื่อง" };
      return { offset: truthOf(f) - truthOf(a), score: 0.97, sure: "matched" };
    },
    cmp_frame: async ({ set, at, path }) => {
      const whole = typeof set === "string" ? load(SETS, []).find((s) => s.id === set) : set;
      if (!whole?.files) throw "หาชุดที่เทียบไม่เจอ";
      const shot = { path, at, state: "wait", url: "", asked: performance.now(), done: 0 };
      S.shots.push(shot);
      const old = waiting.get(path);
      if (old && old.at !== at && !S.late) old.dead = true;
      waiting.set(path, shot);
      try {
        await sleep(slowOf(path, at) ?? S.frameMs);
        if (shot.dead) throw stopped();
        const made = await shoot(whole, at, path);
        Object.assign(shot, { state: "ok", url: made.file });
        return made;
      } catch (e) {
        shot.state = e.kind ?? "fail";
        throw e;
      } finally {
        shot.done = performance.now();
        if (waiting.get(path) === shot) waiting.delete(path);
      }
    },
    cmp_diff: async ({ a, b, gain }) => {
      await sleep(S.diffMs);
      if (!(gain >= 1 && gain <= 32)) throw "ขยายจุดต่างได้ 1 ถึง 32 เท่า";
      return S.difference(a, b, gain);
    },
    cmp_score: () => null,
    cmp_sets: () => ({ items: S.broken ? [] : load(SETS, []), broken: S.broken }),
    cmp_set_save: ({ set }) => {
      if (S.broken) throw `อ่านชุดที่บันทึกไว้ไม่ได้ จึงไม่เขียนทับ ${S.broken}`;
      const items = load(SETS, []),
        saved = { ...set, id: set.id || `c${Date.now()}${next++}`, made: set.made || Date.now() },
        at = items.findIndex((s) => s.id === saved.id);
      if (at < 0) items.unshift(saved);
      else items[at] = saved;
      keep(SETS, items);
      return saved;
    },
    cmp_set_remove: ({ id }) => {
      const items = load(SETS, []);
      keep(
        SETS,
        items.filter((s) => s.id !== id),
      );
      return items.find((s) => s.id === id) ?? null;
    },
    cmp_keep: ({ path, offset }) => {
      keep(OFFSETS, { ...load(OFFSETS, {}), [path]: { offset, sure: "manual" } });
      return null;
    },
    /** ชั้นไฟล์ที่แปลง ไฟล์ใน made แปลงจากต้นฉบับ main */
    venc_shelf: ({ adult }) => ({
      items: adult
        ? []
        : S.converted.map((path, i) => ({
            id: `v${i}`,
            title: fileAt(path).label,
            src: S.files[0].path,
            srcHere: true,
            movie: "m0",
            movieHere: true,
            path,
            here: true,
            cut: fileAt(path).kind === "cut",
            adult: false,
          })),
      broken: null,
    }),
    get_library: async (args, base) => {
      const got = await base("get_library", args);
      return {
        ...got,
        movies: got.movies.map((m) =>
          m.id === "m0"
            ? { ...m, likes: S.likes.map((at) => ({ n: Math.round(at * 24), ms: Math.round(at * 1000), at: 0 })) }
            : m,
        ),
      };
    },
  };
  Object.assign(S, {
    commands,
    shots: [],
    /** ชุดที่บันทึกไว้ */
    sets: () => load(SETS, []),
    /** ภาพบนจอคือของไฟล์ไหน เฟรมไหนของต้นฉบับ */
    about: (url) => S.made.get(url) ?? null,
    colorOf: (path) => order.indexOf(path),
    truth: (path) => truthOf(fileAt(path)),
  });
}
