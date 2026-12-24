// Rust จำลองของการหาเพลงเปิดเพลงปิด ต่อบนหน้าดูหนังจำลอง (check-scene/sim.mjs) · หนังจำลองยาว 150 วินาที 24 เฟรมต่อวินาที
// สั่งจากหน้าเว็บ window.__song { songs, found(songs) } · found คือหาเสร็จแล้วบอกด้วยเหตุการณ์ intro-found
export const OP = [20, 110];
export const ED = [125, 145];
export const both = () => ({
  op: { span: OP, by: "sound" },
  ed: { span: ED, by: "chapter" },
  state: "ready",
  why: "",
});

/** ใส่ก่อนโหลดหน้า · mode ค่าตั้งในหน้าตั้งค่าการเล่นวิดีโอ */
export const songSim = (songs, mode) => async (page) => {
  await page.addInitScript(
    ([songs, mode]) => {
      if (mode) localStorage.setItem("movieShelf.watchPrefs", JSON.stringify({ songs: mode }));
      const S = { songs };
      window.__song = S;
      S.found = (path, next) => {
        S.songs = next;
        window.__emit("intro-found", path);
      };
      window.__simMore = {
        ...window.__simMore,
        intro_get: () => S.songs,
        intro_set: ({ which, span }) => (S.songs = { ...S.songs, state: "ready", [which]: { span, by: "hand" } }),
        intro_again: () => (S.songs = { op: null, ed: null, state: "working", why: "" }),
        intro_stop: () => null,
      };
    },
    [songs, mode],
  );
};
