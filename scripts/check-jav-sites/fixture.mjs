// หนังสมมติกับคำสั่งแทนฝั่ง Rust ของ check-jav-sites.mjs (BUGS ข้อ 987.6) ไม่มีข้อมูลคลังจริง
/** ข้อมูลสมมติ · TEST-005 เว็บหนึ่งให้คนละคน · TEST-010 FANZA ไม่มี · TEST-015 ยังไม่ได้เก็บแยกเว็บ
 * TEST-020 มีเว็บนอกห้าเว็บหลัก · TEST-025 ค่ายในคลังแก้เอง ไม่ตรงกับเว็บไหน
 * TEST-030 ถึง 034 JavLibrary เขียนชื่อต่างกันห้าแบบ แบบละป้าย · TEST-035 มี JavLibrary เว็บเดียวที่ให้ชื่อนักแสดง ไม่มีคานะให้เทียบ */
const NAMES = {
  30: ["辻真希", "つじまき", "Tsuji Maki", "Tsujishin Nozomi"],
  31: ["九条みちる", "くじょうみちる", "Kujo Michiru", "Kujou Michiru"],
  32: ["藤田こずえ", "ふじたこずえ", "Fujita Kozue", "Iwasa Mei"],
  33: ["皆月ひかる", "みなづきひかる", "Minazuki Hikaru", "Minasuki Hikaru"],
  34: ["乙葉カレン", "おとはかれん", "Otoha Karen", "Natsuai Azusa"],
};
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
      actresses: [{ ...act(`花子${i}`, "Hanako"), kana: "はなこ" }],
      tags: ["ドラマ"],
      coverUrl: "https://x.test/a/ab00001/ab00001pl.jpg",
      source: "FANZA",
      updatedAt: "1",
      runtime: "120",
      covers: [],
    };
    const [kanji, kana, real, web] = NAMES[i] ?? [];
    if (web) meta.actresses = [{ ...act(kanji, real), kana }];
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
      "r18.dev": rec({ coverUrl: "https://x.test/r/ab00001pl.jpg" }),
      JavLibrary: rec({
        titleOrig: "",
        titleEn: `Own words ${i}`,
        studio: "Shiken",
        runtime: "",
        coverUrl: `https://x.test/j/${i === 3 ? "gone" : "ab00001"}pl.jpg`,
        ...(i === 5 ? { actresses: [act("別人", "")] } : {}),
        ...(web ? { actresses: [{ ...act("", web), name: web }] } : {}),
      }),
    };
    if (i === 10) delete sites.FANZA;
    if (i === 35) for (const s of ["FANZA", "libredmm", "r18.dev"]) sites[s].meta.actresses = [];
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
  window.__covers = [];
  const pic = (w, h, fill) =>
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/></svg>`,
    );
  const OTHER = pic(700, 471, "#5a7fb5");
  window.__fxOver = {
    jav_meta_list: () => [...M.values()],
    // หน้าดูหนังแกะรหัสของทั้งคลังตอนเปิดโปรแกรม (BUGS ข้อ 1457)
    jav_parse_codes: ({ filenames }) => filenames.map(() => ({ code: "" })),
    // 藤田こずえ เปลี่ยนชื่อเป็น 岩佐めい
    jav_actress_profiles: () => ({
      "Fujita Kozue": {
        kanji: "岩佐めい",
        kana: "いわさめい",
        roman: "Iwasa Mei",
        url: "https://x.test/p1",
        aliases: ["藤田こずえ"],
        aliasNotes: [{ name: "藤田こずえ", kana: "ふじたこずえ", roman: "Fujita Kozue", note: "" }],
        tags: [],
      },
    }),
    // ปกวาดเอง FANZA กับ libredmm ลิงก์เดียวกันและดึงไว้แล้ว r18.dev กับ JavLibrary ต้องโหลดตอนเปิดหน้าต่าง · TEST-003 JavLibrary โหลดไม่ได้
    jav_cover_list: () => [
      {
        code: "TEST-001",
        cands: [
          {
            sites: ["FANZA", "libredmm"],
            urls: ["https://x.test/a/ab00001/ab00001pl.jpg"],
            path: pic(2184, 1468, "#c67a9c"),
          },
        ],
      },
    ],
    jav_download_cover: async (a) => {
      window.__covers.push(a.url);
      await new Promise((r) => setTimeout(r, 150));
      if (a.url.includes("gone")) throw "เว็บตอบ 404";
      return a.url.includes("/j/") ? OTHER : pic(800, 538, "#c67a9c");
    },
    jav_page_image: async (a) => {
      await new Promise((r) => setTimeout(r, 60));
      if (a.url.includes("gone")) throw "เว็บตอบ 404";
      return pic(800, 450, "#c67a9c");
    },
    image_compare: (a) =>
      a.b === OTHER ? { dhash: 30, ahash: 12, verdict: "different" } : { dhash: 1, ahash: 2, verdict: "same" },
    jav_site_list: () => [...B.values()],
    jav_site_one: (a) => B.get(a.code),
    jav_site_page: (a) => ({
      url: "",
      text:
        a.site === "JavLibrary"
          ? page
          : JSON.stringify({
              data: {
                id: "ab00001",
                blank: "",
                actresses: [{ name: "花子1" }],
                sample_url: "https://x.test/v/ab00001.mp4",
                jacket: "https://x.test/r/ab00001pl.jpg",
                gone: "https://x.test/gone.jpg",
                gallery: Array.from({ length: 12 }, (_, i) => ({
                  image_full: `https://x.test/g/${i + 1}-full.jpg`,
                  image_thumb: `https://x.test/g/${i + 1}-thumb.jpg`,
                })),
              },
            }),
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
    jav_home_open: () => {
      window.__log.push(["open-dir"]);
      return null;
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
