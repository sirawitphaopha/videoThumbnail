// คำสั่งค้นบทพูดของ Rust จำลอง (ข้อตกลง 2.6 · รูปร่างคำตอบอยู่ต้นไฟล์ 2.6-ตัวตรวจ.md) · รันในหน้าเว็บหลัง Rust จำลองของฉาก ห้ามอ้างของข้างนอก
// ผลอยู่ที่ window.__find

export function simFind(S, adultDir) {
  const sleep = (ms) => new Promise((go) => setTimeout(go, ms)),
    libraryOf = (adult) => S.films.filter((f) => f.adult === adult),
    /** อ่านซับเสร็จแล้ว ประโยคของเรื่องนี้ค้นได้ */
    read = new Set(S.films.map((f) => f.path).filter((p) => !S.unread.includes(p)));

  // ---------- เทียบคำแบบไม่สนเว้นวรรค เครื่องหมาย ตัวเล็กใหญ่ และลำดับวรรณยุกต์
  /** ตัวอักษรที่ใช้เทียบ พร้อมตำแหน่งในประโยคเดิม */
  const letters = (text) => {
    const quiet = [...text.matchAll(/\([^)]*\)|\[[^\]]*\]|（[^）]*）/g)].map((m) => [m.index, m.index + m[0].length]),
      out = [];
    for (let i = 0; i < text.length; i++) {
      if (quiet.some(([a, b]) => i >= a && i < b)) continue;
      for (const c of text[i].normalize("NFKC").toLowerCase()) if (/[\p{L}\p{N}\p{M}]/u.test(c)) out.push({ c, i });
    }
    // สระบนล่างกับวรรณยุกต์ที่ติดกันพิมพ์ลำดับไหนตาก็เห็นเหมือนกัน · ำ แยกเป็น ํ กับ า แล้ว วรรณยุกต์หลัง า ย้ายมาก่อน
    for (let k = 1; k < out.length; k++)
      if (/[\u0e48-\u0e4b]/.test(out[k].c) && out[k - 1].c === "\u0e32") [out[k - 1], out[k]] = [out[k], out[k - 1]];
    const mark = (x) => /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(x.c);
    for (let k = 0; k < out.length; k++) {
      let end = k;
      while (end < out.length && mark(out[end])) end++;
      if (end - k > 1) out.splice(k, end - k, ...out.slice(k, end).sort((a, b) => (a.c < b.c ? -1 : 1)));
      k = Math.max(k, end - 1);
    }
    return out;
  };
  /** ท่อนที่เจอกับไม่เจอ ต่อกันแล้วได้ประโยคเดิม · ไม่เจอคืน null */
  const cut = (text, want) => {
    const have = letters(text),
      line = have.map((x) => x.c).join(""),
      on = Array.from({ length: text.length }, () => false);
    let from = want ? line.indexOf(want) : -1;
    if (from < 0) return null;
    for (; from >= 0; from = line.indexOf(want, from + want.length)) {
      const at = have.slice(from, from + want.length).map((x) => x.i);
      on.fill(true, Math.min(...at), Math.max(...at) + 1);
    }
    const parts = [];
    for (let i = 0; i < text.length; i++)
      if (parts.at(-1)?.hit === on[i]) parts.at(-1).text += text[i];
      else parts.push({ text: text[i], hit: on[i] });
    return parts;
  };

  const find = ({ q, scope, adult, limit }) => {
    const films = libraryOf(adult).filter((f) => !scope || f.path === scope),
      waiting = films.filter((f) => !read.has(f.path)).length,
      want = letters(q)
        .map((x) => x.c)
        .join(""),
      all = films
        .filter((f) => read.has(f.path) && !f.kind)
        .flatMap(({ path, id, title, tracks }) =>
          tracks
            .flatMap(({ track, file = null, lang, lines }) =>
              lines.map(([from, to, text]) => ({
                path,
                movie: id,
                title,
                track,
                file,
                lang,
                from,
                to,
                parts: cut(text, want),
              })),
            )
            .filter((h) => h.parts)
            .sort((a, b) => a.from - b.from),
        ),
      [one] = films;
    return {
      state: waiting ? "waiting" : (scope && one?.kind) || "ready",
      waiting,
      why: (scope && !waiting && one?.why) || "",
      total: all.length,
      hits: all.slice(0, limit),
    };
  };
  const stateOf = (adult) => {
    const films = libraryOf(adult),
      done = films.filter((f) => read.has(f.path)),
      brief = ({ path, id, title }) => ({ path, movie: id, title });
    return {
      done: done.length,
      total: films.length,
      image: done.filter((f) => f.kind === "image").map(brief),
      none: done.filter((f) => f.kind === "none").length,
      failed: done.filter((f) => f.kind === "failed").map((f) => ({ ...brief(f), why: f.why })),
    };
  };
  const tell = ({ path, adult }) => {
    const { done, total } = stateOf(adult);
    window.__emit("scene-lines", { adult, path, done, total });
  };
  const filmAt = (path) => S.films.find((f) => f.path === path);
  /** อ่านจบหนึ่งเรื่อง */
  const finish = (path) => {
    read.add(path);
    tell(filmAt(path));
  };

  window.__simMore = {
    ...window.__simMore,
    scene_lines_find: async (args) => {
      if (!("scope" in args) || typeof args.adult !== "boolean" || !(args.limit > 0)) throw "ส่งช่องไม่ครบ";
      while (S.wait) await sleep(15);
      return find(args);
    },
    scene_lines_state: () => ({ regular: stateOf(false), adult: stateOf(true) }),
    get_settings: async (args, base) => {
      const got = await base("get_settings", args);
      return { ...got, settings: { ...got.settings, adultFolders: [adultDir] } };
    },
    get_library: async (args, base) => {
      const got = await base("get_library", args),
        [sample] = got.movies;
      return {
        ...got,
        movies: S.films
          .filter((f) => !f.offShelf)
          .map(({ id, path, title, adult }) => ({
            ...(got.movies.find((m) => m.path === path) ?? sample),
            id,
            path,
            name: title,
            root: adult ? adultDir : "D:\\หนัง",
          })),
      };
    },
  };

  Object.assign(S, {
    /** คำตอบที่ถูกตอนนี้ ไม่ผ่านคำสั่ง ตัวตรวจใช้เทียบกับที่ขึ้นบนจอ */
    truth: (q, { scope = null, adult = false, limit = 200 } = {}) => find({ q, scope, adult, limit }),
    state: stateOf,
    /** อ่านเรื่องที่ค้างอยู่ให้จบ ไม่บอกเรื่องคือทุกเรื่อง */
    read: (path) =>
      S.films.filter((f) => !read.has(f.path) && (!path || f.path === path)).forEach((f) => finish(f.path)),
    /** ไฟล์ซับเปลี่ยน ประโยคเก่าหายทันที อ่านใหม่เสร็จใน readMs · hold ไว้แล้วค่อยเรียก read เอง */
    edit: (path, change) => {
      const film = filmAt(path);
      Object.assign(film, change);
      read.delete(path);
      tell(film);
      if (!S.hold) setTimeout(() => finish(path), S.readMs);
    },
  });
  window.__find = S;
}
