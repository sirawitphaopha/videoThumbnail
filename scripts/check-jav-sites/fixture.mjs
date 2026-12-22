// หนังสมมติกับคำสั่งแทนฝั่ง Rust ของ check-jav-sites.mjs (BUGS ข้อ 987.6) ไม่มีข้อมูลคลังจริง
/** ข้อมูลสมมติ · TEST-005 เว็บหนึ่งให้คนละคน · TEST-010 FANZA ไม่มี · TEST-015 ยังไม่ได้เก็บแยกเว็บ
 * TEST-020 มีเว็บนอกห้าเว็บหลัก · TEST-025 ค่ายในคลังแก้เอง ไม่ตรงกับเว็บไหน */
export function fixture() {
  const act = (kanji, romaji) => ({ name: kanji, kanji, romaji, aliases: [], kana: "" });
  const metas = [],
    books = [];
  for (let i = 1; i <= 80; i++) {
    const code = `TEST-${String(i).padStart(3, "0")}`;
    const meta = {
      movieId: i === 1 ? "m0" : `t${i}`,
      code,
      titleOrig: `題名${i}`,
      titleEn: `Title ${i}`,
      releaseDate: "2022-02-22",
      studio: "試験",
      label: "",
      series: "",
      director: "監督",
      actresses: [act(`花子${i}`, `Test Hanako`)],
      tags: ["ドラマ"],
      coverUrl: "https://x.test/a/ab00001/ab00001pl.jpg",
      source: "FANZA",
      updatedAt: "1",
      runtime: "120",
      covers: [],
    };
    metas.push(i === 25 ? { ...meta, studio: "自作社" } : meta);
    if (i === 15) continue;
    const rec = (x) => ({
      meta: { ...meta, movieId: "", ...x },
      at: "1766300000000",
      url: `https://x.test/${code}`,
      pageBytes: 1000,
    });
    const sites = {
      FANZA: rec({ titleEn: "" }),
      libredmm: rec({ titleEn: "", releaseDate: "2022-02-18" }),
      "r18.dev": rec({}),
      JavLibrary: rec({
        titleOrig: "",
        titleEn: `Own words ${i}`,
        studio: "Shiken",
        runtime: "",
        ...(i === 5 ? { actresses: [act("別人", "Betsu Jin")] } : {}),
      }),
    };
    if (i === 10) delete sites.FANZA;
    if (i === 20) sites.MGStage = rec({});
    books.push({ code, sites, errs: { Jav321: "ตอบ 503" } });
  }
  const page = `<html><head><script>document.title="โดนรัน"</script><link rel=stylesheet href="//x.test/a.css"></head><body><p>โฆษณา</p>
    <div id="video_title"><h3><a href="//x.test/1" onclick="alert(1)">TEST-001 Title</a></h3></div>
    <div id="video_info"><table><tr><td class="header">Cast:</td><td><img src="//x.test/i.jpg">Test Hanako<iframe src="//x.test"></iframe></td></tr></table></div></body></html>`;
  return { metas, books, page };
}

/** แทนคำสั่งฝั่ง Rust ของหน้านี้ รันในหน้าเว็บก่อนโปรแกรมเริ่ม · จดคำสั่งที่เขียนหรือออกข้างนอกลง window.__log */
export function mock({ metas, books, page }) {
  const M = new Map(metas.map((m) => [m.movieId, m])),
    B = new Map(books.map((x) => [x.code, x])),
    KEY = { release: "releaseDate" };
  window.__log = [];
  window.__fxOver = {
    jav_meta_list: () => [...M.values()],
    jav_actress_profiles: () => ({}),
    // ปกวาดเอง สองเว็บแรกได้ไฟล์เดียวกัน JavLibrary มีลิงก์ปกแต่ยังไม่ได้โหลด
    jav_cover_list: () => [
      {
        code: "TEST-001",
        cands: [
          {
            sites: ["FANZA", "libredmm"],
            path:
              "data:image/svg+xml," +
              encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="538"><rect width="800" height="538" fill="#c67a9c"/></svg>',
              ),
          },
        ],
      },
    ],
    jav_site_list: () => [...B.values()],
    jav_site_one: (a) => B.get(a.code),
    jav_site_page: (a) => ({
      url: "",
      text:
        a.site === "JavLibrary"
          ? page
          : JSON.stringify({ data: { id: "ab00001", blank: "", actresses: [{ name: "花子1" }] } }),
    }),
    jav_site_pick: (a) => {
      window.__log.push(["pick", a.movieId, a.picks]);
      const c = structuredClone(M.get(a.movieId));
      for (const [f, s] of Object.entries(a.picks)) c[KEY[f] ?? f] = B.get(a.code).sites[s].meta[KEY[f] ?? f];
      return c;
    },
    jav_meta_save: (a) => {
      window.__log.push(["save", a.meta.movieId]);
      M.set(a.meta.movieId, a.meta);
      return a.meta;
    },
    jav_fetch_one: async (a) => {
      window.__log.push(["fetch", a.code, a.force]);
      await new Promise((r) => setTimeout(r, 300));
      if (window.__fetchFail) throw "เว็บตอบ 503";
      B.get(a.code).sites.FANZA.meta.runtime = "121";
      return M.get(a.movieId);
    },
    jav_site_pages_clear: () => {
      window.__log.push(["clear"]);
      for (const x of B.values()) for (const r of Object.values(x.sites)) r.pageBytes = 0;
      return 300;
    },
    jav_browser_open_external: (a) => {
      window.__log.push(["open", a.url]);
      return null;
    },
    graph_save: (a) => {
      window.__csv = a.text;
      return a.path;
    },
  };
}
