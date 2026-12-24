// หน้าต่างหาเรื่องที่คุ้มในหน้าตัวแทน (check-encode-score/stand-in.mjs) · รันในหน้าเว็บหลัง standInAim ห้ามอ้างของข้างนอก
// วาดเฉพาะแถวใกล้จอเหมือนหน้าจริง · หน้าตัวแทนวาดใหม่ทั้งหน้าทุกครั้ง จึงจำที่เลื่อนไว้คืนเอง
export const WORTH_STYLE = `
[data-worth] { display: flex; flex-direction: column; height: 100%; } .dlg:has([data-worth]) { overflow: hidden; }
[data-worth-list] { flex: 1; min-height: 0; overflow-y: auto; position: relative; border-top: 1px solid #8884; }
[data-worth-row] { position: absolute; left: 0; right: 0; height: 46px; display: grid; grid-template-columns: 34px 1fr 190px 90px 250px 130px; gap: 10px; align-items: center; padding: 0 8px; border-bottom: 1px solid #8883; cursor: pointer; }
[data-worth-row] > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } [data-worth-tick] { width: 26px; height: 26px; padding: 0; justify-content: center; }`;

export function standInWorth(P) {
  const { h, icon, button, invoke, draw, size, aim: A } = P,
    TALL = 46,
    SPARE = 6,
    plain = P.pages.encode,
    SAYS = {
      modern: "เป็น H.265 หรือ AV1 อยู่แล้ว",
      small: "ไฟล์เล็กอยู่แล้ว",
      bad: "ไฟล์เสียหรืออ่านไม่ได้",
      made: "แปลงไปแล้ว",
      gone: "หาไฟล์ไม่เจอตอนนี้",
      unknown: "ข้อมูลไม่ครบ",
    };
  let w = null,
    turn = 0;
  const range = ({ low, high }) => `${size(low)} ถึง ${size(high)}`,
    queued = (row) => A.items.some((i) => i.job.src === row.path && ["wait", "work"].includes(i.state));

  async function ask(adult) {
    const mine = ++turn;
    Object.assign(w, { adult, state: "load", rows: [], skipped: [], to: "", why: "", top: 0 });
    w.ticked.clear();
    draw();
    try {
      const answer = await invoke("venc_worth", { adult });
      if (w && mine === turn) Object.assign(w, answer, { state: "done" });
    } catch (e) {
      if (w && mine === turn) Object.assign(w, { state: "fail", why: [e.title, ...e.detail].join(" ") });
    }
    draw();
  }
  const open = () => {
    w = { ticked: new Set(), busy: false, told: "" };
    void ask(false);
  };
  const close = () => {
    if (!w) return false;
    w = null;
    turn++;
    draw();
    return true;
  };
  P.escape.unshift(close);
  const chosen = () => w.rows.filter((r) => w.ticked.has(r.movie));
  async function add() {
    const [item] = A.targets(),
      files = chosen().map(({ path, movie, title, adult }) => ({ path, movie, title, adult }));
    Object.assign(w, { busy: true, told: "" });
    draw();
    try {
      const { preset, presetName } = item ?? { preset: "matroska-h265-hq", presetName: "H.265 คุณภาพสูง" };
      await invoke("venc_queue_add", { files, spec: A.spec(), preset, presetName });
      w?.ticked.clear();
    } catch (e) {
      if (w) w.told = [e.title, ...e.detail].join(" ");
    }
    if (w) w.busy = false;
    draw();
  }

  function rowOf(row, i) {
    const inQueue = queued(row),
      on = w.ticked.has(row.movie),
      toggle = () => {
        if (inQueue) return;
        if (on) w.ticked.delete(row.movie);
        else w.ticked.add(row.movie);
        draw();
      };
    return h(
      "div",
      { "data-worth-row": row.movie, style: `top:${i * TALL}px`, onclick: toggle },
      h(
        "button",
        {
          type: "button",
          role: "checkbox",
          "data-worth-tick": "",
          "data-key": `tick-${row.movie}`,
          "aria-checked": String(on),
          "aria-label": `เลือก ${row.title}`,
          "aria-disabled": inQueue ? "true" : null,
          title: inQueue ? "อยู่ในคิวแล้ว" : null,
        },
        on ? icon() : "",
      ),
      h("span", { title: row.title }, row.title),
      h("span", { "data-worth-why": "" }, row.why),
      h("span", { "data-worth-size": "" }, size(row.size)),
      h("span", { "data-worth-gain": "" }, icon(), ` คืนราว ${range(row.gain)}`),
      inQueue ? h("span", { "data-worth-queued": "" }, icon(), " อยู่ในคิวแล้ว") : h("span"),
    );
  }
  /** ช่องเลื่อนกับแถวที่ใกล้จอ · เลื่อนแล้ววาดแถวใหม่ก่อนจอขึ้นภาพ */
  function list() {
    const box = h("div", { "data-worth-list": "" }),
      inside = h("div", { style: `height:${w.rows.length * TALL}px` }),
      fill = () => {
        if (!w) return;
        w.top = box.scrollTop;
        const from = Math.max(0, Math.floor(w.top / TALL) - SPARE),
          to = Math.ceil((w.top + box.clientHeight) / TALL) + SPARE;
        inside.replaceChildren(...w.rows.slice(from, to).map((r, i) => rowOf(r, from + i)));
        // แถวเดิมถูกแทน ช่องที่อยู่ด้วยแป้นพิมพ์ต้องได้โฟกัสคืน
        if (document.activeElement === document.body) inside.querySelector(`[data-key="${w.focus}"]`)?.focus();
      };
    box.append(inside);
    box.addEventListener("scroll", fill);
    box.addEventListener("focusin", (e) => (w.focus = e.target.dataset.key));
    const top = w.top;
    queueMicrotask(() => {
      box.scrollTop = top;
      fill();
    });
    return box;
  }
  P.dialogs.push(() => {
    if (!w || P.at.page !== "encode") return null;
    const picked = chosen(),
      sum = picked.reduce((n, r) => ({ low: n.low + r.gain.low, high: n.high + r.gain.high }), { low: 0, high: 0 }),
      skipped = w.skipped.reduce((n, s) => n + s.count, 0);
    return h(
      "div",
      { class: "dlg", role: "dialog", "aria-label": "หาเรื่องที่คุ้มจะแปลง" },
      h(
        "div",
        { "data-worth": "", "data-state": w.state },
        h("h4", { style: "margin:0" }, icon(), " หาเรื่องที่คุ้มจะแปลง"),
        h(
          "div",
          { class: "line" },
          [false, true].map((adult) =>
            button(
              { "data-worth-lib": adult ? "adult" : "normal", "aria-pressed": String(w.adult === adult) },
              adult ? "คลังหนังผู้ใหญ่" : "คลังหนัง",
              () => void ask(adult),
            ),
          ),
          button({ "data-worth-close": "" }, "ปิด", close),
        ),
        w.state === "done" &&
          h(
            "div",
            { "data-worth-skipped": "", class: "line" },
            icon(),
            `ข้าม ${skipped} เรื่อง`,
            w.skipped.map((s) => h("span", { "data-worth-skip": s.why }, `${SAYS[s.why]} ${s.count}`)),
          ),
        w.state === "load" && h("p", { role: "status" }, icon(), " กำลังอ่านคลัง"),
        w.state === "fail" && h("p", { "data-worth-fail": "", role: "alert" }, icon(), ` ${w.why}`),
        w.state === "done" && !w.rows.length && h("p", { "data-worth-none": "" }, icon(), " ไม่มีเรื่องที่แปลงแล้วคุ้ม"),
        w.state === "done" && w.rows.length > 0 && list(),
        h(
          "div",
          { class: "line" },
          h(
            "span",
            { "data-worth-sum": "" },
            picked.length ? `เลือก ${picked.length} เรื่อง จะได้คืนราว ${range(sum)}` : "ยังไม่ได้เลือกเรื่อง",
          ),
          button({ "data-worth-add": "" }, "ใส่คิว", add, w.busy ? "กำลังใส่คิว" : picked.length ? "" : "ติ๊กเรื่องที่จะแปลงก่อน"),
          w.told && h("span", { role: "alert" }, icon(), ` ${w.told}`),
        ),
      ),
    );
  });
  P.pages.encode = () => {
    const main = plain();
    main.prepend(button({ "data-worth-open": "" }, "หาเรื่องที่คุ้ม", open));
    return main;
  };
}
