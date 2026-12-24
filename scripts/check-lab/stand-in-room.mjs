// หน้าตาของห้องลองค่าในหน้าตัวแทน แถวละระดับ ช่องค่า ฉาก แบบวัด (stand-in-page.mjs) · รันในหน้าเว็บหลัง standInLab ห้ามอ้างของข้างนอก
export function standInRoom(P) {
  const { at, h, icon, button, invoke, draw, size, time, scoreText, KIND } = P,
    { infoOf, exesOf, stuck, go, close, use, compare } = P.room,
    WHY = { dark: "ฉากมืด", fast: "ฉากเคลื่อนไหวเร็ว", flat: "ฉากไล่สีเรียบ" };
  const nameOf = (value) => {
    const { field, name } = P.lab,
      exe = field === "exe" && exesOf().find((e) => e.id === value);
    return exe ? `${exe.name} ${exe.version}` : `${name} ${value}`;
  };
  const scoreBox = (s) =>
    h(
      "span",
      { "data-lab-score": s.kind },
      s.mean === null
        ? `${KIND[s.kind]} ${s.why}`
        : `${KIND[s.kind]} ${scoreText(s.kind, s.mean)}${s.kind === "vmaf" ? ` ร้อยละหนึ่งที่แย่สุด ${scoreText(s.kind, s.low1)}` : ""}`,
    );
  function rowOf(c) {
    const done = c.state === "done";
    return h(
      "div",
      { "data-lab-row": c.value, "data-state": c.state, class: c.state === "wait" ? "wait" : "" },
      h("b", {}, nameOf(c.value)),
      c.shots.map((s, i) =>
        h(
          "button",
          {
            type: "button",
            "data-lab-shot": i,
            "aria-label": `เทียบ ${nameOf(c.value)} ฉากที่ ${i + 1}`,
            onclick: () => compare(c.value, i),
          },
          h("img", { src: s.file, alt: "" }),
        ),
      ),
      done &&
        h(
          "span",
          { "data-lab-size": "", title: `น่าจะอยู่ระหว่าง ${size(c.whole.low)} ถึง ${size(c.whole.high)}` },
          icon(),
          ` ราว ${size(c.whole.bytes)}`,
        ),
      done && h("span", { "data-lab-time": "" }, icon(), ` ${time(c.seconds)}`),
      done && c.scores.map(scoreBox),
      c.why && h("span", { "data-lab-why": "" }, icon(), ` ${c.why}`),
      done && button({ "data-lab-use": "" }, "ใช้ค่านี้", () => use(c.value)),
    );
  }
  /** สองระดับที่อยู่ติดกัน คะแนนแบบเดียวกันห่างไม่ถึง 1 */
  function nearText({ cells }) {
    const done = cells.filter((c) => c.state === "done"),
      of = (c) => c.scores.find((s) => s.kind === "ssimulacra2")?.mean ?? null,
      pair = done.slice(1).flatMap((c, i) => {
        const [a, b] = [of(done[i]), of(c)];
        return a !== null && b !== null && Math.abs(a - b) < 1
          ? [`${nameOf(done[i].value)} กับ ${nameOf(c.value)}`]
          : [];
      });
    return pair.length > 0 && `คะแนน SSIMULACRA2 ห่างกันไม่ถึง 1 ต่างกันน้อยกว่าที่ตาเห็น ${pair.join(" และ ")}`;
  }
  function valueBox(lab) {
    const f = infoOf(lab.field);
    if (lab.field === "exe" || f.choices) {
      const list = f ? f.choices.map((c) => [c.value, c.label ?? c.value]) : exesOf().map((e) => [e.id, e.name]);
      return list.map(([value, text]) => {
        const on = lab.values.includes(value),
          toggle = () => {
            lab.values = on ? lab.values.filter((v) => v !== value) : [...lab.values, value];
            draw();
          };
        return button(
          { "data-lab-value": value, "aria-pressed": String(on) },
          text,
          toggle,
          !on && lab.values.length === 5 ? "ลองได้ครั้งละห้าค่า" : "",
        );
      });
    }
    return [0, 1, 2, 3, 4].map((i) =>
      h("input", {
        "data-key": `lab-${i}`,
        "aria-label": `ค่าที่ ${i + 1}`,
        value: lab.values[i] ?? "",
        oninput: (e) => {
          lab.values = [0, 1, 2, 3, 4].map((n) => (n === i ? e.target.value.trim() : (lab.values[n] ?? "")));
          draw();
        },
      }),
    );
  }
  function sceneBox(lab) {
    return lab.scenes.map((s, i) =>
      h(
        "span",
        { "data-lab-scene": s.why, class: "line" },
        icon(),
        `${s.name || WHY[s.why]} ${time(s.from)}`,
        (lab.saved ?? []).map((x) =>
          button({ "data-lab-swap": x.id }, `ใช้ ${x.name}`, () => {
            lab.scenes[i] = { why: "saved", from: x.from, to: Math.min(x.to, x.from + 4), name: x.name, note: "" };
            draw();
          }),
        ),
      ),
    );
  }
  P.dialogs.push(() => {
    const { lab } = P;
    if (!lab || at.page !== "encode") return null;
    const near = nearText(lab);
    return h(
      "div",
      { class: "dlg", role: "dialog" },
      h(
        "div",
        { "data-lab": "", "data-state": lab.state },
        h("h4", { "data-lab-field": lab.field }, icon(), ` ลองค่า ${lab.name}`),
        h("p", {}, "คะแนนคือความเหมือนต้นฉบับ ไม่ใช่ความสวยของภาพ"),
        h("div", { "data-lab-values": "", class: "line" }, valueBox(lab)),
        h("div", { class: "line" }, sceneBox(lab)),
        h(
          "div",
          { class: "line" },
          Object.entries(KIND).map(([kind, name]) =>
            button(
              { "data-lab-kind": kind, "aria-pressed": String(lab.kinds.includes(kind)) },
              kind === "butteraugli" ? `${name} เลขน้อยดีกว่า` : name,
              () => {
                lab.kinds = lab.kinds.includes(kind) ? lab.kinds.filter((k) => k !== kind) : [...lab.kinds, kind];
                draw();
              },
            ),
          ),
        ),
        h(
          "div",
          { class: "line" },
          button({ "data-lab-go": "" }, "เริ่มลอง", go, stuck(lab)),
          lab.state === "work" && button({ "data-lab-stop": "" }, "หยุด", () => invoke("lab_stop", { id: lab.id })),
          lab.step && h("span", { "data-lab-step": "", role: "status" }, icon(), ` ${lab.step}`),
          button({ "data-lab-close": "" }, "ปิด", close),
        ),
        lab.why && h("p", { "data-lab-why": "", role: "alert" }, icon(), ` ${lab.why}`),
        near && h("p", { "data-lab-near": "" }, icon(), ` ${near}`),
        h("div", {}, lab.cells.map(rowOf)),
      ),
    );
  });
}
