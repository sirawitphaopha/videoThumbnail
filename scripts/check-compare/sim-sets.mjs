// ชุดที่บันทึกไว้กับระยะที่เลื่อนเอง ของ Rust จำลองหน้าเทียบเฟรม (แผน encode ชั้น 4.1) · รันในหน้าเว็บก่อน simCommands ห้ามอ้างของข้างนอก
// จดลง localStorage แทนไฟล์ โหลดหน้าใหม่จึงเท่ากับปิดแล้วเปิดโปรแกรม
export function simSets(S) {
  const SETS = "sim-compares",
    OFFSETS = "sim-cmp-offsets",
    keep = (key, value) => localStorage.setItem(key, JSON.stringify(value)),
    load = (key, or) => JSON.parse(localStorage.getItem(key)) ?? or;
  let next = 1;
  /** ชุดที่บันทึกไว้ */
  S.sets = () => load(SETS, []);
  S.offsets = () => load(OFFSETS, {});
  S.setCommands = {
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
  };
}
