// หน้าตาของวิธีตั้งคะแนนในหน้าตัวแทน ปุ่มเลือกวิธี ช่องคะแนน ผลการหา แถวคิว และรายละเอียดไฟล์ที่แปลง (stand-in.mjs) · รันในหน้าเว็บหลัง standInAim ห้ามอ้างของข้างนอก
export function standInScore(P) {
  const { h, icon, button, invoke, draw, size, time, KIND, aim: A } = P,
    { WORDS, ...NAME } = KIND,
    FIRST = { ssimulacra2: 85, vmaf: 95 },
    plain = P.pages.encode;
  const word = (kind, value) => WORDS[kind].find(([from]) => value >= from)[1];

  function ways(rate, codec) {
    const no = codec.rates.includes("crf") ? "" : `${codec.label} ไม่มีค่า crf ให้ปรับ จึงตั้งคะแนนไม่ได้`;
    return h(
      "div",
      { class: "line" },
      button(
        { "data-enc-by": "crf", "aria-pressed": String(rate.mode === "crf") },
        "crf",
        () => A.set({ mode: "crf" }),
        no,
      ),
      button(
        { "data-enc-by": "score", "aria-pressed": String(rate.mode === "score") },
        "ตั้งคะแนน",
        () => A.set({ mode: "score", score: rate.score ?? { kind: "ssimulacra2", value: 85 } }),
        no,
      ),
    );
  }
  function result(item) {
    const v = A.view(item),
      { found } = v,
      rounds = v.state === "old" ? [] : (found?.rounds ?? v.rounds ?? []),
      score = item.job.spec.video.rate.score,
      done = v.state === "done",
      why = { old: "แก้ค่าหลังหาแล้ว ผลเดิมใช้ไม่ได้แล้ว ลองหาใหม่", cannot: found?.why, fail: v.why }[v.state];
    return h(
      "div",
      { "data-enc-aim": "", "data-state": v.state },
      v.step && h("p", { role: "status" }, icon(), ` ${v.step}`),
      rounds.map((r) =>
        h(
          "div",
          { "data-enc-aim-round": r.round },
          icon(),
          h("span", {}, `รอบที่ ${r.round} crf ${r.crf}`),
          h("span", {}, `${NAME[score.kind]} ${r.got.toFixed(1)}`),
        ),
      ),
      done && [
        h("p", { "data-enc-aim-crf": "" }, icon(), ` ใช้ crf ${found.crf}`),
        h("p", { "data-enc-aim-got": "" }, icon(), ` ได้ ${NAME[found.kind]} ${found.got.toFixed(1)}`),
        h(
          "p",
          {
            "data-enc-aim-size": "",
            title: `น่าจะอยู่ระหว่าง ${size(found.estimate.low)} ถึง ${size(found.estimate.high)}`,
          },
          icon(),
          ` ราว ${size(found.estimate.bytes)}`,
        ),
        h("p", { "data-enc-aim-time": "" }, icon(), ` ${time(found.estimate.seconds)}`),
        button({ "data-enc-aim-use": "" }, "ใช้ crf นี้", () => A.use(found.crf)),
      ],
      why && h("p", { "data-enc-aim-why": "" }, icon(), ` ${why}`),
    );
  }
  function scoreBox(rate) {
    const { kind, value } = rate.score,
      [item, more] = A.targets(),
      busy = item && !more && A.view(item).state === "work";
    const commit = (e) => {
      const typed = Number.parseFloat(e.target.value),
        next = Math.round(Math.min(100, Math.max(30, typed)) * 2) / 2;
      if (Number.isNaN(typed) || next === value) return draw();
      return A.set({ score: { kind, value: next } });
    };
    return h(
      "div",
      { "data-enc-score": "" },
      h(
        "div",
        { class: "line" },
        Object.keys(FIRST).map((k) =>
          button({ "data-enc-score-kind": k, "aria-pressed": String(k === kind) }, NAME[k], () =>
            A.set({ score: { kind: k, value: FIRST[k] } }),
          ),
        ),
        h("input", {
          "data-enc-score-in": "",
          "aria-label": `คะแนน ${NAME[kind]}`,
          title: "ใส่ได้ 30 ถึง 100",
          value,
          onchange: commit,
        }),
        h("span", { "data-enc-score-word": "" }, icon(), ` ${word(kind, value)}`),
      ),
      h(
        "div",
        { class: "line" },
        button({ "data-enc-findcrf": "" }, "ลองหา crf", A.find, busy ? "กำลังหาอยู่" : A.blocked()),
        busy && button({ "data-enc-findcrf-stop": "" }, "หยุด", A.stop),
      ),
      item && !more && result(item),
    );
  }
  /** บรรทัดสภาพของเรื่องในคิว */
  function status(item) {
    const step = A.steps.get(item.id),
      last = A.rounds.get(item.id)?.at(-1),
      { found } = item.result ?? {},
      name = NAME[item.job.spec.video.rate.score?.kind];
    if (item.state === "work" && step)
      return h(
        "span",
        { "data-enc-status": "" },
        icon(),
        ` ${Math.floor(step.pct)}% ${step.phase}${last ? ` crf ${last.crf} ได้ ${name} ${last.got.toFixed(1)}` : ""}`,
      );
    if (found)
      return h(
        "span",
        { "data-enc-aimed": "" },
        icon(),
        ` crf ${found.crf} ได้ ${NAME[found.kind]} ${found.got.toFixed(1)}`,
      );
    if (item.problem)
      return h("span", { "data-enc-why": "" }, icon(), ` ${[item.problem.title, ...item.problem.detail].join(" ")}`);
    return null;
  }

  P.pages.encode = () => {
    const main = plain(),
      sec = main.querySelector("[data-enc-quality]");
    for (const row of main.querySelectorAll("[data-enc-row]")) {
      const id = row.dataset.encRow,
        item = A.items.find((i) => i.id === id),
        line = item && status(item);
      if (line) row.append(line);
      if (A.picked.includes(id)) row.style.outline = "1px solid #b0357a";
      const name = row.querySelector("[data-enc-title]");
      name.title = item?.title ?? "";
      name.addEventListener("click", (e) => {
        A.picked = e.ctrlKey ? [...A.picked, id] : [id];
        draw();
      });
    }
    if (!A.codecs.length) return main;
    const { rate } = A.spec().video;
    sec.dataset.mode = rate.mode;
    if (rate.mode !== "crf") sec.querySelector("[data-enc-crf-in]").remove();
    sec.prepend(ways(rate, A.codec()));
    if (rate.mode === "score") sec.append(scoreBox(rate));
    return main;
  };

  // ---------- ชั้นไฟล์ที่แปลง
  let made = null,
    open = null;
  const show = async (id) => {
    open = { id, more: null };
    draw();
    open.more = await invoke("venc_shelf_more", { id });
    draw();
  };
  P.pages.encshelf = () => {
    if (!made) {
      made = [];
      void invoke("venc_shelf", { adult: false }).then((r) => ((made = r.items), draw()));
    }
    const found = open?.more?.found;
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
          { "data-es-detail": open.id, "data-ready": !!open.more },
          found &&
            h("p", { "data-es-aimed": "" }, icon(), ` crf ${found.crf} ได้ ${NAME[found.kind]} ${found.got.toFixed(1)}`),
          button({ "data-es-close": "" }, "ปิด", () => ((open = null), draw())),
        ),
    );
  };
}
