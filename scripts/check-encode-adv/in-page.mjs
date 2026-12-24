// ตัววัดของหน้าต่างตั้งค่าละเอียด รันในหน้าเว็บหลัง installMeasure ของ check-encode ห้ามอ้างของข้างนอก (BUGS ข้อ 1075) · ผลอยู่ที่ window.__adv
export function installAdv(WIN) {
  const THAI = /[ก-๙]/;
  const { seen, style, rgba } = window.__see;
  const win = () => document.querySelector(WIN),
    list = () => win().querySelector("[data-adv-list]");

  /** พาแถวมากลางกล่องเลื่อน แล้วรอจนวาดของข้างใน */
  const reach = async (css) => {
    let was = null;
    for (let i = 0; i < 120; i++) {
      // สลับแท็บแล้วหน้าจอเปลี่ยนแถวเป็นชิ้นใหม่ได้ ต้องหาใหม่ทุกเฟรม จับชิ้นเก่าไว้แล้วรอเก้อ
      const row = win()?.querySelector(css);
      if (row && row !== was) row.scrollIntoView({ block: "center" });
      if (row && row === was && !row.hasAttribute("data-far") && row.childElementCount) return true;
      was = row;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return false;
  };
  const inList = (row) => {
    const r = row.getBoundingClientRect(),
      b = list().getBoundingClientRect();
    return r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
  };

  /** จุดเล็กมีสีในแถว ทั้งที่เป็นชิ้นจริงและที่วาดด้วย ::before ::after */
  const dot = (row) => {
    for (const e of [row, ...row.querySelectorAll("*")])
      for (const pseudo of [null, "::before", "::after"]) {
        const s = getComputedStyle(e, pseudo);
        if (pseudo && (s.content === "none" || s.content === "normal")) continue;
        const w = parseFloat(s.width),
          h = parseFloat(s.height);
        const color = s.backgroundImage !== "none" ? s.backgroundImage : s.backgroundColor,
          painted = s.backgroundImage !== "none" || rgba(s.backgroundColor)[3] > 0.5;
        if (w > 3 && w < 13 && Math.abs(w - h) < 1.5 && painted && s.visibility !== "hidden") return color;
      }
    return null;
  };

  /** แถวที่วาดแล้วและเห็นอยู่ในกล่องเลื่อน ผิดตรงไหนบ้าง · names คือชื่อที่ผ่านตาแล้ว */
  const screen = () => {
    const rows = [...list().querySelectorAll("[data-adv-f], [data-adv-own]")].filter((r) => {
      const a = r.getBoundingClientRect(),
        b = list().getBoundingClientRect();
      return a.bottom > b.top + 1 && a.top < b.bottom - 1;
    });
    const bad = [];
    for (const row of rows) {
      const name = row.dataset.advF ?? row.dataset.advOwn,
        use = row.dataset.use ?? "yes";
      if (row.hasAttribute("data-far") || !row.childElementCount) {
        bad.push(`${name} อยู่ในจอแต่ยังไม่วาด`);
        continue;
      }
      const tip = row.querySelector("[data-info]");
      if (!tip || !seen(tip)) bad.push(`${name} ไม่มี ⓘ`);
      if (use === "yes" ? !row.querySelector("[data-adv-in]") : row.querySelector("[data-adv-in]"))
        bad.push(`${name} ${use === "yes" ? "ไม่มีช่องให้ปรับ" : "กดไม่ได้แต่มีช่องให้ปรับ"}`);
      if (use !== "yes" && !THAI.test(row.querySelector("[data-adv-why]")?.textContent ?? ""))
        bad.push(`${name} กดไม่ได้แต่ไม่บอกเหตุผล`);
    }
    return { names: rows.map((r) => r.dataset.advF).filter(Boolean), bad };
  };
  const scroll = async (to) => {
    const box = list(),
      was = box.scrollTop;
    box.scrollTop = to === "top" ? 0 : was + box.clientHeight - 60;
    for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
    return box.scrollTop > was + 1;
  };

  /** ข้อความคำสั่งบนจอ ทุกรอบ */
  const command = () => [...win().querySelectorAll("[data-adv-run]")].map((r) => r.textContent).join("\n");
  const state = (css) => {
    const row = win().querySelector(css);
    if (!row) return null;
    const box = row.querySelector("[data-adv-in]"),
      say = (x) => (row.querySelector(x)?.innerText ?? "").replace(/[\u200b\u2060\u00ad]/g, "").trim();
    return {
      changed: row.hasAttribute("data-changed"),
      off: row.getAttribute("data-off"),
      lit: row.hasAttribute("data-lit"),
      set: box?.hasAttribute("data-set") ?? false,
      input: box?.querySelector("input")?.value ?? null,
      hint: box?.querySelector("input")?.placeholder ?? null,
      on: box?.querySelector("[role=switch]")?.getAttribute("aria-checked") ?? null,
      picked: box?.querySelector(".dd")?.innerText.trim() ?? null,
      why: say("[data-adv-why]"),
      kind: row.querySelector("[data-adv-why]")?.dataset.kind ?? null,
      usual: say("[data-adv-default]"),
      dot: dot(row),
      dim: Number(style(row.querySelector("[data-adv-in]") ?? row).opacity),
      inView: inList(row),
    };
  };
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const until = async (test) => {
    for (let i = 0; i < 120; i++) {
      const got = test();
      if (got) return got;
      await frame();
    }
    return null;
  };
  const write = (input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const plain = (e) => e.innerText.replace(/[\u200b\u2060\u00ad]/g, "").trim();
  const MENU = '.menu[role="listbox"]';
  /** ตัวเลือกที่ข้อความตรงทั้งคำ ไม่ใช่แค่มีคำนี้ */
  const optionAt = (label) =>
    [...document.querySelectorAll(`${MENU} [role=option]`)].findIndex((o) => {
      const text = plain(o);
      return text === label || text.startsWith(`${label} `) || text.startsWith(`${label}\n`);
    });
  /** แถวที่วาดอยู่แล้วใช้ได้เลย ไม่ต้องเลื่อน ไล่พันกว่าช่องเร็วขึ้นเท่าตัว */
  const near = (css) => {
    const row = win()?.querySelector(css);
    return row && !row.hasAttribute("data-far") && row.childElementCount ? true : reach(css);
  };
  /** ตั้งหลายช่องรวดเดียวผ่านตัวควบคุมบนจอ คืนสภาพของแถวทันทีหลังตั้ง · ใช้ตอนไล่ครบพันกว่าช่อง ฉากอื่นใช้เมาส์กับแป้นจริง */
  const edit = async (jobs) => {
    const out = [];
    for (const { css, kind, value, label } of jobs) {
      if (!(await near(css))) {
        out.push({ lost: true });
        continue;
      }
      const box = win().querySelector(`${css} [data-adv-in]`);
      if (kind === "switch") box.querySelector("[role=switch]").click();
      else if (kind === "many") box.querySelector(`[data-adv-many="${value}"]`).click();
      else if (kind === "choice") {
        box.querySelector(".dd").click();
        const at = (await until(() => document.querySelector(MENU))) ? optionAt(label ?? value) : -1;
        if (at < 0) out.push({ lost: true, menu: [...document.querySelectorAll(`${MENU} [role=option]`)].map(plain) });
        document.querySelectorAll(`${MENU} [role=option]`)[Math.max(0, at)]?.click();
        await until(() => !document.querySelector(MENU));
        if (at < 0) continue;
      } else if (kind === "parts")
        for (let i = 0; i < value.length; i++) {
          write(win().querySelectorAll(`${css} [data-adv-in] input`)[i], value[i]);
          await frame();
        }
      else write(box.querySelector("input"), value);
      await until(() => win().querySelector(css)?.hasAttribute("data-changed"));
      out.push(state(css));
    }
    return out;
  };
  const undo = async (list) => {
    for (const css of list) {
      await near(css);
      win().querySelector(`${css} [data-adv-reset]`)?.click();
      await until(() => !win().querySelector(css)?.hasAttribute("data-changed"));
    }
  };
  const count = (tab) => Number(win().querySelector(`[data-adv-tab="${tab}"]`)?.dataset.count ?? 0);

  window.__adv = { reach, screen, scroll, command, state, count, edit, undo, optionAt };
}

/** จดว่าเคยเห็นและเคยกดอะไรในหน้าต่างนี้ ปุ่มที่ไม่มีฉากไหนกดจะโผล่ในรายงาน */
export function installNotes(WIN) {
  const FOCUS = "button, input, textarea, [role=switch], [role=button], [tabindex='0']";
  const { seen, short } = window.__see;
  /** จดปุ่มที่เคยเห็นกับที่กดแล้ว แถวของค่านับรวมเป็นชนิดของช่อง ไม่นับทีละค่า */
  const keyOf = (e) => {
    // ปุ่มเปิดห้องลองค่า check-lab.mjs กดแล้ว
    if (e.closest(".infotip, .menu, [data-info], [data-lab-open]")) return null;
    for (let x = e; x && x !== document.body; x = x.parentElement)
      for (const { name, value } of x.attributes) {
        if (!name.startsWith("data-adv-")) continue;
        const part = name.slice(9);
        if (part === "in") return `ช่อง ${x.dataset.kind}`;
        if (["f", "own", "list", "matrix", "zone", "chip", "many", "word", "part"].includes(part)) return part;
        return ["tab", "find-step", "fill", "zone-in"].includes(part) ? `${part}=${value}` : part;
      }
    const dlg = e.closest(".dlg")?.querySelector("[data-enc-dlg]")?.dataset.encDlg ?? "";
    return `${dlg} “${short(e.getAttribute("aria-label") || e.textContent, 40)}”`;
  };
  const OURS = `${WIN} , [data-enc-dlg^="adv"]`,
    mine = (e) => e.closest(OURS) ?? e.closest(".dlg")?.querySelector(OURS);
  const told = new Set();
  const tell = (kind, e) => {
    const key = keyOf(e);
    if (!key || told.has(kind + key)) return;
    told.add(kind + key);
    window.__advNote(kind, key);
  };
  let due = 0;
  const scan = () => {
    due = 0;
    for (const e of document.querySelectorAll(`.dlg :is(${FOCUS})`)) if (mine(e) && seen(e)) tell("seen", e);
  };
  new MutationObserver(() => (due ||= setTimeout(scan, 60))).observe(document, { childList: true, subtree: true });
  for (const type of ["click", "input", "pointerdown"])
    addEventListener(
      type,
      (ev) => {
        // ที่สคริปต์สั่งเองไม่นับ ต้องกดหรือพิมพ์จริง
        const e = ev.isTrusted && ev.target.closest?.(FOCUS);
        if (e && mine(e)) tell("hit", e);
      },
      true,
    );
}
