// เติมช่อง files ให้คำตอบของ Rust จำลองเดิม (แผน encode ชั้น 2.5) · รันในหน้าเว็บหลัง simJoin ห้ามอ้างของข้างนอก
export function simDoor() {
  const S = window.__join,
    { here } = S.plans;
  /** เติมช่องของชั้นนี้ให้คำตอบของ Rust จำลองเดิม */
  const dressed = (s) => ({ files: [], ...s, here: s.here && here(s) });
  const after = {
    scene_list: (got) => ({ ...got, items: got.items.map(dressed) }),
    scene_add: dressed,
    scene_set: dressed,
    scene_remove: ({ items: gone }, { trash }) => {
      let binned = 0;
      if (trash)
        for (const f of gone.flatMap((s) => s.files ?? [])) {
          S.forget(f.path);
          S.trash.push(f.path);
          binned++;
        }
      return { items: gone.map(dressed), binned };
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
}
