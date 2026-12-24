// หน้าเทียบเฟรมกับกราฟคะแนน และชั้นไฟล์ที่แปลงของหน้าตัวแทน (stand-in-page.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function standInCompare(P) {
  const { h, icon, button, invoke, draw, time, scoreText, KIND } = P,
    /** ชุดที่เทียบอยู่ */
    cmp = { files: [], on: "", at: 0, shot: null, kind: "ssimulacra2", score: null, busy: "", why: "" };
  let turn = 0,
    serial = 0;
  P.openCompare = async (req, on) => {
    P.show("compare");
    const mine = ++turn,
      { files } = await invoke("cmp_open", { paths: req.files.map((f) => f.path) });
    if (mine !== turn) return;
    const [base] = files;
    for (const f of files) {
      if (f.sure === "none") Object.assign(f, await invoke("cmp_match", { base: base.path, path: f.path, at: req.at }));
    }
    Object.assign(cmp, { files, on: on ?? base.path, at: req.at ?? 0, score: null, busy: "", why: "" });
    await shoot();
  };
  if (window.__cmp) window.__cmp.go = (req) => P.openCompare(req);
  const setOf = () => ({ id: "", name: "", made: 0, base: cmp.files[0].path, files: cmp.files, frames: [] });
  async function shoot() {
    const mine = ++turn;
    cmp.shot = null;
    draw();
    const shot = await invoke("cmp_frame", { set: setOf(), at: cmp.at, path: cmp.on }).catch(() => null);
    if (mine !== turn) return;
    cmp.shot = shot;
    draw();
  }
  const look = (path) => {
    cmp.on = path;
    void shoot();
  };
  const seek = (time) => {
    cmp.at = time;
    void shoot();
  };

  async function measure() {
    const id = `score-${Date.now()}-${++serial}`,
      other = cmp.files.find((f) => f.path === cmp.on && f !== cmp.files[0]) ?? cmp.files[1];
    Object.assign(cmp, { busy: id, score: null, why: "" });
    draw();
    try {
      const { kind } = cmp,
        got = await invoke("cmp_score", { a: cmp.files[0].path, b: other.path, kind, id, offset: other.offset });
      if (cmp.busy !== id) return;
      cmp.score = got;
    } catch (e) {
      if (cmp.busy !== id) return;
      cmp.why = e?.kind === "cancelled" ? "" : String(e);
    }
    cmp.busy = "";
    draw();
  }
  function graph({ kind, points, worst, mean, low1 }) {
    const NS = "http://www.w3.org/2000/svg",
      svg = document.createElementNS(NS, "svg"),
      line = document.createElementNS(NS, "polyline"),
      [low, high] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))],
      end = points.at(-1)[0];
    for (const [k, v] of Object.entries({ width: 600, height: 80, viewBox: "0 0 600 80" })) svg.setAttribute(k, v);
    line.setAttribute(
      "points",
      points.map(([x, y]) => `${(x / end) * 600},${75 - ((y - low) / (high - low || 1)) * 70}`).join(" "),
    );
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "currentColor");
    svg.append(line);
    return h(
      "div",
      { "data-score-graph": kind },
      h(
        "p",
        {},
        icon(),
        ` ${KIND[kind]} เฉลี่ย ${scoreText(kind, mean)} ร้อยละหนึ่งที่แย่สุด ${scoreText(kind, low1)}${kind === "butteraugli" ? " เลขน้อยดีกว่า" : ""}`,
      ),
      svg,
      h(
        "div",
        { class: "line" },
        worst.map((w, n) =>
          button({ "data-score-worst": n }, `${KIND[kind]} ${scoreText(kind, w.value)} ที่ ${time(w.at)}`, () =>
            seek(w.at),
          ),
        ),
      ),
    );
  }
  P.pages.compare = () => {
    const { files, on, shot, kind, busy, score, why } = cmp;
    return h(
      "main",
      { "data-comparepage": "", "data-state": files.length ? "ready" : "opening" },
      files.map((f, n) =>
        h(
          "div",
          { "data-cmp-file": n + 1, "data-on": f.path === on, class: "line" },
          button({ "data-cmp-pick": "" }, f.label, () => look(f.path)),
        ),
      ),
      h(
        "div",
        { "data-cmp-view": "" },
        shot ? h("img", { "data-cmp-img": "", src: shot.file, alt: "" }) : h("i", { "data-cmp-busy": "" }, "…"),
      ),
      h(
        "section",
        { class: "line" },
        Object.entries(KIND).map(([k, name]) =>
          button({ "data-score-kind": k, "aria-pressed": String(k === kind) }, name, () => {
            Object.assign(cmp, { kind: k, score: null });
            draw();
          }),
        ),
        button({ "data-score-go": "" }, "วัดทั้งไฟล์", measure, busy ? "กำลังวัดอยู่" : ""),
        busy && button({ "data-score-stop": "" }, "หยุด", () => invoke("lab_stop", { id: busy })),
        why && h("p", { role: "alert" }, icon(), ` ${why}`),
      ),
      score && graph(score),
    );
  };

  // ---------- ชั้นไฟล์ที่แปลง
  let made = [],
    open = null;
  const readShelf = async () => {
    made = (await invoke("venc_shelf", { adult: false }))?.items ?? [];
    if (open) open.more = await invoke("venc_shelf_more", { id: open.id });
    draw();
  };
  P.hears.push((name) => name === "venc-shelf" && void readShelf());
  const show = async (id) => {
    open = { id, more: null, busy: "", why: "" };
    draw();
    open.more = await invoke("venc_shelf_more", { id });
    draw();
  };
  async function measureMade({ item }) {
    const id = `score-${Date.now()}-${++serial}`,
      mine = open;
    mine.busy = id;
    draw();
    await invoke("cmp_score", { a: item.src, b: item.path, kind: "ssimulacra2", id }).catch((e) => {
      mine.why = e?.kind === "cancelled" ? "" : String(e);
    });
    mine.busy = "";
    draw();
  }
  P.pages.encshelf = () => {
    if (!made.length) void readShelf();
    const more = open?.more;
    return h(
      "main",
      { "data-encshelf": "normal" },
      h(
        "div",
        { "data-es-list": "" },
        made.map((x) => h("div", { "data-es-card": x.id, onclick: () => void show(x.id) }, x.title)),
      ),
      open &&
        h(
          "aside",
          { "data-es-detail": open.id, "data-ready": !!more },
          more?.score &&
            h(
              "p",
              { "data-es-score": "" },
              icon(),
              ` คะแนนภาพ ${KIND[more.score.kind]} ${scoreText(more.score.kind, more.score.value)}`,
            ),
          more &&
            button(
              { "data-score-go": "" },
              "วัดคะแนน",
              () => void measureMade(more),
              open.busy ? "กำลังวัดอยู่" : more.item.here ? "" : "หาไฟล์ที่แปลงไม่เจอ",
            ),
          open.busy && button({ "data-score-stop": "" }, "หยุด", () => invoke("lab_stop", { id: open.busy })),
          open.why && h("p", { role: "alert" }, open.why),
          button({ "data-es-close": "" }, "ปิด", () => ((open = null), draw())),
        ),
    );
  };
}
