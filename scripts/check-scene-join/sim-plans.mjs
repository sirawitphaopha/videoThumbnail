// ตัดหรือรวมฉากแล้วจะได้อะไร ของ Rust จำลอง (ข้อตกลง 2.5 หัวข้อ 1 กับ 2) · รันในหน้าเว็บหลัง Rust จำลองของฉากกับ encode ห้ามอ้างของข้างนอก
export function simPlans(S, film, names) {
  const scenes = window.__scene,
    fileName = (path) => path.split("\\").pop();
  const find = (id) => {
      const s = scenes.list().find((x) => x.id === id);
      if (!s) throw "หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว";
      return s;
    },
    filmOf = (s) => S.films.find((f) => f.path === s.file.path) ?? S.films[0],
    traitsOf = (s) => ({ ...filmOf(s).traits, ...S.odd[s.id] }),
    here = (s) => !S.lost.includes(s.file.path);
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
  S.plans = { find, here, planOf, joinPlanOf };
}
