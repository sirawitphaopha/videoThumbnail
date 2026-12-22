// วางตารางเทียบหลายเว็บลงในหน้าตั้งค่าจริงของโปรแกรม สำหรับ jav-compare.html (BUGS ข้อ 987.3) · ไม่มีข้อมูลหนังในไฟล์นี้
const DATA = "/test-media/ผลลอง-720/มอคอัปเทียบเว็บ/data.json";
const FIELDS = [
  ["titleOrig", "ชื่อหนังญี่ปุ่น"],
  ["titleEn", "ชื่อหนังอังกฤษ"],
  ["cast", "นักแสดง"],
  ["studio", "ค่าย"],
  ["label", "ป้าย"],
  ["series", "ซีรีส์"],
  ["director", "ผู้กำกับ"],
  ["release", "วันวางขาย"],
  ["runtime", "ความยาว"],
];
const SVG = (p, s = 15) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  cmp: '<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sort: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  refetch:
    '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  csv: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bare = (s) => s.split("（")[0];
const norm = (s) => s.toLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
const jp = (s) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(s);
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const DATE = (d) => (d ? `${Number(d.slice(8))} ${MON[d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** กติกาเลือกและเทียบค่า ใช้ร่วมกันทั้งตารางรวมและหน้าต่าง */
function rules(D) {
  const S = D.sites;
  const user = {}; // เว็บที่กดเลือกเองในมอคอัป
  const has = (r, s, f) => {
    const x = r.by[s];
    return !!x && (f === "cast" ? x.cast.length > 0 : !!x[f]);
  };
  // ลำดับที่เคาะไว้ FANZA → libredmm → r18.dev · วันวางขายไม่เอา libredmm ก่อน (BUGS ข้อ 986.3)
  const order = (f) => (f === "release" ? S.filter((s) => s !== "libredmm").concat("libredmm") : S);
  const used = (r, f) => user[r.code + f] ?? order(f).find((s) => has(r, s, f));
  const text = (r, s, f) => {
    const x = r.by[s];
    if (!x) return "";
    return f === "cast" ? x.cast.map((a) => bare(a.k || a.r)).join(" ") : x[f];
  };
  // ชื่อหนังไม่นับชื่อนักแสดงต่อท้าย
  const key = (r, s, f) => {
    let t = norm(text(r, s, f));
    if (f !== "titleOrig") return t;
    for (const o of S)
      for (const a of r.by[o]?.cast ?? []) for (const n of a.k.split(/[（）]/)) if (n) t = t.replace(norm(n), "");
    return t;
  };
  const LANG = ["studio", "label", "series", "director", "cast"];
  const differs = (r, s, f) => {
    const u = used(r, f);
    if (!u || s === u || !has(r, s, f)) return false;
    // ภาษาคนละแบบเทียบกันไม่ได้ เช่น アタッカーズ กับ Attackers
    if (LANG.includes(f) && jp(text(r, u, f)) !== jp(text(r, s, f))) return false;
    return key(r, s, f) !== key(r, u, f);
  };
  const cls = (r, s, f) => {
    if (!has(r, s, f)) return "none";
    if (used(r, f) === s) return "use";
    return differs(r, s, f) ? "diff" : "";
  };
  const shown = (r) =>
    (r.by.libredmm ?? r.by["r18.dev"])?.cast.map((a) => D.rom[bare(a.k)] ?? a.r).join(" ") ?? "";
  return { S, user, has, used, differs, cls, shown };
}

/** ค่าในช่องหนึ่งช่อง */
function cell(R, r, s, f) {
  if (!R.has(r, s, f)) return "—";
  const x = r.by[s];
  const yomi = (t) => (t ? `<div class="yomi">${esc(t)}</div>` : "");
  if (f === "cast") return x.cast.map((a) => `<div>${esc(a.k || a.r)}${yomi(a.y)}${a.k ? yomi(a.r) : ""}</div>`).join("");
  if (f === "release") return DATE(x.release);
  if (f === "runtime") return `${x.runtime} นาที`;
  const en = x[f + "En"];
  return `<div class="clamp">${esc(x[f])}</div>${en && en !== x[f] ? yomi(en) : ""}`;
}

/** เปิดหน้าตั้งค่าจริง เพิ่มหัวข้อใหม่ต่อจากปกหนังผู้ใหญ่ คืนพื้นที่เนื้อหา */
async function openSettings(d) {
  const css = d.createElement("link");
  css.rel = "stylesheet";
  css.href = "/docs/mockups/jav-compare.css?ver=" + Date.now();
  d.head.append(css);
  d.querySelector('button.nav[aria-label="ตั้งค่า"]').click();
  for (let i = 0; i < 100 && !d.querySelector('[data-setnav="adultCovers"]'); i++) await wait(50);
  const from = d.querySelector('[data-setnav="adultCovers"]');
  from.click();
  await wait(700);
  const nav = from.cloneNode(true);
  nav.querySelector("svg").outerHTML = SVG(I.cmp, 18);
  nav.querySelector("span").textContent = "เทียบข้อมูลจากเว็บ";
  nav.dataset.setnav = "jcmp";
  from.classList.remove("on");
  nav.classList.add("on");
  from.after(nav);
  const card = d.querySelector('[data-setcard="adultCovers"]');
  const box = card?.closest(".setwrap") ?? d.querySelector(".setwrap");
  for (const c of box.children) c.style.display = "none";
  const host = d.createElement("div");
  host.className = "setcard";
  box.append(host);
  const h = Math.floor(d.defaultView.innerHeight - host.getBoundingClientRect().top);
  host.style.cssText = `height:${h}px;box-sizing:border-box;padding:14px 20px 12px;background:#fff`;
  return host;
}

const INFO = `<button type="button" class="jcmp-i" aria-label="อธิบายสี">${SVG('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>', 16)}</button>`;
const LEG = `<div class="jcmp-leg"><span><i class="k-use"></i>ใช้อยู่</span><span><i class="k-diff"></i>ให้ไม่ตรงกับที่ใช้อยู่</span><span><i class="k-none"></i>ไม่มีข้อมูล</span>${INFO}</div>`;
const SEARCH = `<div class="search" style="width:210px">${SVG(I.search, 16)}<div class="sb-field"><div class="sb-draw"><span class="ph">ค้นรหัส ชื่อหนัง นักแสดง</span></div></div></div>`;
const HEAD = `<h3><span>เทียบข้อมูลจากเว็บ</span><button type="button" class="btn btn-ghost">${SVG(I.csv)}บันทึกเป็น csv</button></h3>`;

/** ตารางรวมทั้งคลังสามแบบ */
function tables(D, R, host, open) {
  const { S } = R;
  const st = { sort: "code", down: false, keep: "all", field: "cast" };
  const nosite = (r) => S.every((s) => !r.by[s]);
  const KEEP = {
    all: () => true,
    diff: (r) => S.some((s) => R.differs(r, s, st.field)),
    nofanza: (r) => !r.by.FANZA,
    empty: (r) => !R.used(r, st.field),
    nosite,
  };
  const keyOf = (r) => {
    if (st.sort === "code") return r.code;
    return st.sort === "name" ? R.shown(r) : cell(R, r, st.sort, st.field).replace(/<[^>]+>/g, "");
  };
  // ช่องว่างไปท้ายเสมอ ไม่ว่าเรียงทางไหน
  const list = () =>
    D.rows.filter(KEEP[st.keep]).sort((a, b) => {
      const [x, y] = [keyOf(a), keyOf(b)].map((k) => (k === "—" ? "" : k));
      if (!x || !y) return Number(!x) - Number(!y);
      return x.localeCompare(y, "ja") * (st.down ? -1 : 1);
    });
  const chip = (t, n, k) =>
    `<button type="button" class="tabchip${st.keep === k ? " on" : ""}" data-keep="${k}">${t} (${n.toLocaleString()})</button>`;
  const th = (t, k) =>
    `<th><button type="button" data-sort="${k}">${t}${st.sort !== k ? SVG(I.sort, 12) : SVG(st.down ? I.down : '<path d="m18 15-6-6-6 6"/>', 13)}</button></th>`;
  const foot = () => `<div class="jcmp-foot"><span>แสดงตัวอย่าง ${list().length} จาก ${D.total} เรื่อง</span><span>กดที่แถวเพื่อเปิดหน้าต่างเทียบของเรื่องนั้น</span></div>`;
  const code = (r) => `<b class="code">${r.code}</b>`;
  const name = (r) => `<span class="rom">${esc(R.shown(r)) || "—"}</span>`;
  const rows = (f) => list().map((r) => `<tr data-code="${r.code}">${f(r)}</tr>`).join("");
  const wire = (draw) => {
    host.querySelectorAll("tr[data-code]").forEach((t) => (t.onclick = () => open(t.dataset.code)));
    host.querySelectorAll("[data-keep]").forEach((b) => (b.onclick = () => ((st.keep = b.dataset.keep), draw())));
    host.querySelectorAll("[data-sort]").forEach(
      (b) =>
        (b.onclick = () => {
          st.down = st.sort === b.dataset.sort && !st.down;
          st.sort = b.dataset.sort;
          draw();
        }),
    );
  };
  const bar = () => `<div class="jcmp-bar"><div class="tabs">${chip("ทุกเรื่อง", D.total, "all")}${chip("นักแสดงไม่ตรงกัน", D.count.cast.diff, "diff")}${chip("FANZA ไม่มี", D.noFanza, "nofanza")}${chip("ไม่มีเว็บไหนมี", D.noSite, "nosite")}</div>${SEARCH}</div>`;

  const t1 = (f) => {
    if (f !== st.field && st.sort === "name") st.sort = "code";
    st.field = f;
    const c = D.count[f];
    const cast = f === "cast";
    host.innerHTML = `<div class="jcmp">${HEAD}
      <div class="tabs" style="align-self:flex-start">${FIELDS.map(([k, t]) => `<button type="button" class="tabchip${k === f ? " on" : ""}" data-f="${k}">${t}</button>`).join("")}</div>
      <div class="jcmp-bar"><div class="tabs">${chip("ทุกเรื่อง", D.total, "all")}${chip("ไม่ตรงกัน", c.diff, "diff")}${chip("FANZA ไม่มี", D.noFanza, "nofanza")}${chip("ยังว่าง", c.none, "empty")}</div>${SEARCH}</div>
      <div style="margin-bottom:8px">${LEG}</div>
      <div class="jcmp-wrap"><table class="jcmp-t"><colgroup><col style="width:90px">${cast ? '<col style="width:132px">' : ""}${S.map(() => "<col>").join("")}</colgroup>
      <thead><tr>${th("รหัส", "code")}${cast ? th("ชื่อที่แสดง", "name") : ""}${S.map((s) => th(s, s)).join("")}</tr></thead>
      <tbody>${rows((r) => `<td>${code(r)}</td>${cast ? `<td>${name(r)}</td>` : ""}${S.map((s) => `<td class="${R.cls(r, s, f)}">${cell(R, r, s, f)}</td>`).join("")}`)}</tbody></table></div>${foot()}</div>`;
    host.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => t1(b.dataset.f)));
    wire(() => t1(f));
  };

  const t2 = () => {
    const mark = (r, f) => {
      const u = R.used(r, f);
      const k = !u ? "none" : S.some((s) => R.differs(r, s, f)) ? "diff" : "";
      return `<td><span class="jcmp-c ${k}">${u ?? "—"}</span></td>`;
    };
    host.innerHTML = `<div class="jcmp">${HEAD}${bar()}
      <div class="jcmp-leg" style="margin-bottom:8px"><span><i style="background:#e9f3ea;border:1px solid #a9d0af"></i>ทุกเว็บตรงกัน</span><span><i class="k-diff"></i>มีเว็บที่ให้ไม่ตรงกัน</span><span><i class="k-none"></i>ไม่มีข้อมูล</span><span>ชื่อในช่องคือเว็บที่ใช้อยู่</span></div>
      <div class="jcmp-wrap"><table class="jcmp-t jcmp-m"><colgroup><col style="width:84px"><col style="width:120px">${FIELDS.map(() => "<col>").join("")}</colgroup>
      <thead><tr>${th("รหัส", "code")}${th("ชื่อที่แสดง", "name")}${FIELDS.map(([, t]) => `<th>${t.replace("ชื่อหนัง", "ชื่อ")}</th>`).join("")}</tr></thead>
      <tbody>${rows((r) => `<td>${code(r)}</td><td>${name(r)}</td>${FIELDS.map(([f]) => mark(r, f)).join("")}`)}</tbody></table></div>${foot()}</div>`;
    wire(t2);
  };

  const t3 = () => {
    const W = { titleOrig: 170, titleEn: 170, cast: 128, release: 98, runtime: 76 };
    const cols = FIELDS.map(([f]) => S.map(() => `<col style="width:${W[f] ?? 120}px">`).join("")).join("");
    const sub = FIELDS.map(() => S.map((s, i) => `<th class="${i ? "" : "gs"}">${s}</th>`).join("")).join("");
    const line = (r) =>
      FIELDS.map(([f]) => S.map((s, i) => `<td class="${R.cls(r, s, f)}${i ? "" : " gs"}">${cell(R, r, s, f)}</td>`).join("")).join("");
    host.innerHTML = `<div class="jcmp">${HEAD}${bar()}<div style="margin-bottom:8px">${LEG}</div>
      <div class="jcmp-wrap"><table class="jcmp-t jcmp-w"><colgroup><col style="width:90px">${cols}</colgroup>
      <thead><tr><th class="fx" rowspan="2">รหัส</th>${FIELDS.map(([, t]) => `<th class="g" colspan="5">${t}</th>`).join("")}</tr><tr class="sub">${sub}</tr></thead>
      <tbody>${rows((r) => `<td class="fx">${code(r)}</td>${line(r)}`)}</tbody></table></div>${foot()}</div>`;
    host.querySelector(".jcmp-wrap").scrollLeft = 1700;
    wire(t3);
  };
  return { t1, t2, t3 };
}

/** หน้าต่างเทียบของเรื่องเดียวสามแบบ */
function popup(d, D, R, kind, code, state = {}) {
  const { S } = R;
  d.querySelector("[data-jcmp-dlg]")?.remove();
  const r = D.rows.find((x) => x.code === code);
  const site = state.site ?? "JavLibrary";
  const field = state.field ?? "cast";
  const back = d.createElement("div");
  back.className = "dlg-back";
  back.dataset.jcmpDlg = "1";
  const nd = FIELDS.filter(([f]) => S.some((s) => R.differs(r, s, f))).length;
  const top = `<div class="jcmp-top"><div class="ttl"><div><span class="javpill code">${r.code}</span> <b>${esc(R.shown(r)) || "—"}</b></div><div class="small">${esc(r.by.libredmm?.titleOrig ?? r.by["r18.dev"]?.titleEn ?? "—")}</div></div>${LEG}<span class="javpill warn">เว็บให้ไม่ตรงกัน ${nd} ช่อง</span></div>`;

  const cols = kind === "p2" ? S.filter((s) => r.by[s]) : S;
  const siteTh = (s) =>
    `<th class="site${kind === "p2" && s === site ? " on" : ""}" data-site="${s}"><button type="button"><span class="lk">${s}</span>${kind === "p1" ? SVG(I.ext, 12) : ""}<span class="sub">${r.by[s] ? "เก็บไว้ 21 ธ.ค." : "ไม่มีเรื่องนี้"}</span></button></th>`;
  const tagCell = (s) => {
    const x = r.by[s];
    if (!x?.tagN) return `<td class="none">—</td>`;
    return `<td><div class="clamp">${esc(x.tags.join(", "))}</div><div class="yomi">ทั้งหมด ${x.tagN} แท็ก</div></td>`;
  };
  const covCell = (s) => (r.by[s] ? `<td class="${R.used(r, "release") === s ? "use" : ""}"><div class="cov"></div></td>` : `<td class="none">—</td>`);
  const table = () => `<div class="jcmp-wrap"><table class="jcmp-t jcmp-p"><colgroup><col style="width:${kind === "p2" ? 92 : 112}px">${cols.map(() => "<col>").join("")}</colgroup>
    <thead><tr><th>ช่องข้อมูล</th>${cols.map(siteTh).join("")}</tr></thead><tbody>
    ${FIELDS.map(([f, t]) => `<tr><td class="f">${t}</td>${cols.map((s) => `<td class="pick ${R.cls(r, s, f)}" data-pf="${f}" data-ps="${s}">${cell(R, r, s, f)}</td>`).join("")}</tr>`).join("")}
    <tr><td class="f">แท็ก</td>${cols.map(tagCell).join("")}</tr><tr><td class="f">ปก</td>${cols.map(covCell).join("")}</tr></tbody></table></div>`;

  const page = () => {
    const x = r.by[site];
    const url = { JavLibrary: "www.javlibrary.com", Jav321: "www.jav321.com" }[site] ?? "เว็บนี้ส่งมาเป็นรายการข้อมูล ไม่มีหน้าเว็บ";
    const info = [
      ["ID", code],
      ["Release Date", x.release],
      ["Length", x.runtime && x.runtime + " min"],
      ["Director", x.director],
      ["Maker", x.studio],
      ["Label", x.label],
      ["Genre", x.tags.join(", ")],
      ["Cast", x.cast.map((a) => a.r || a.k).join(", ")],
    ];
    return `<div class="jcmp-web"><div class="jcmp-url"><b>${site}</b><span>${url}</span><button type="button" class="btn btn-ghost btn-sm">${SVG(I.ext, 13)}เปิดเว็บจริง</button></div>
      <div class="jcmp-page"><div class="logo">${site}</div><h5>${code} ${esc(x.titleEn || x.titleOrig)}</h5><div class="cov">ปก</div>
      <dl>${info.filter((y) => y[1]).map(([a, b]) => `<dt>${a}:</dt><dd>${esc(b)}</dd>`).join("")}</dl></div></div>`;
  };

  const castLine = (s) =>
    r.by[s].cast
      .map((a) => `<b>${esc(a.k || a.r)}</b>${[a.y, a.k ? a.r : ""].filter(Boolean).map((q) => `<span class="small" style="margin-left:12px">${esc(q)}</span>`).join("")}`)
      .join("<br>");
  const one = () => {
    const list = FIELDS.map(([f, t]) => {
      const n = S.filter((s) => R.differs(r, s, f)).length;
      return `<button type="button" class="${f === field ? "on" : ""}" data-field="${f}"><span>${t}</span>${n ? `<span class="javpill warn">ต่าง ${n}</span>` : ""}</button>`;
    });
    const vals = S.map((s) => {
      const c = R.cls(r, s, field);
      const v = field === "cast" && R.has(r, s, "cast") ? castLine(s) : cell(R, r, s, field);
      const see = c === "none" ? "" : `<button type="button" class="btn btn-ghost btn-sm">${SVG(I.ext, 13)}ดูหน้าเว็บที่เก็บไว้</button>`;
      return `<div class="jcmp-v ${c}" data-pf="${field}" data-ps="${s}"><span class="rd"></span><b>${s}</b><div class="val">${v}</div>${see}</div>`;
    });
    return `<div class="jcmp-one"><div class="jcmp-list">${list.join("")}</div><div class="jcmp-vals">${vals.join("")}</div></div>`;
  };

  const body = { p1: table, p2: () => `<div class="jcmp-two">${table()}${page()}</div>`, p3: one }[kind]();
  back.innerHTML = `<div class="dlg" style="max-width:1200px;height:100%"><h4>เทียบข้อมูลจากทุกเว็บ</h4><div class="jcmp-dlg">${top}${body}</div>
    <div class="acts split"><button type="button" class="btn btn-ghost">${SVG(I.refetch)}ดึงใหม่ทุกเว็บ</button><span style="display:flex;gap:8px"><button type="button" class="btn btn-ghost" data-x>${SVG(I.x)}ปิด</button><button type="button" class="btn btn-main">${SVG(I.save)}บันทึกค่าที่เลือก</button></span></div></div>`;
  d.body.append(back);
  const again = (k, s) => popup(d, D, R, k, code, s);
  back.querySelector("[data-x]").onclick = () => back.remove();
  back.querySelectorAll("[data-site]").forEach((b) => (b.onclick = () => r.by[b.dataset.site] && again("p2", { site: b.dataset.site })));
  back.querySelectorAll("[data-field]").forEach((b) => (b.onclick = () => again("p3", { field: b.dataset.field })));
  back.querySelectorAll("[data-pf]").forEach(
    (b) =>
      (b.onclick = () => {
        const { pf, ps } = b.dataset;
        if (!R.has(r, ps, pf)) return;
        R.user[code + pf] = ps;
        again(kind, { site, field });
      }),
  );
}

export async function mount(d, v) {
  const D = await fetch(encodeURI(DATA))
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (!D) return "เครื่องนี้ไม่มีข้อมูลคลังทดสอบ";
  const R = rules(D);
  const host = await openSettings(d);
  const T = tables(D, R, host, (code) => popup(d, D, R, v[0] === "p" ? v : "p1", code));
  if (v === "t2") T.t2();
  else if (v === "t3") T.t3();
  else T.t1("cast");
  if (v[0] === "p") popup(d, D, R, v, "DASD-971");
  return "โหลดแล้ว กดปุ่มช่องข้อมูล แถว หัวคอลัมน์ และช่องในหน้าต่างได้จริง";
}
