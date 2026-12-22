// sets-11-15 · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, T, click, clickText, nav, over, pick, wait } from "./helpers.mjs";
import { SRC, toastText } from "./sets-3-4.mjs";
import { posterWithImage } from "./sets-1-2.mjs";
import { graphOpen } from "./sets-5-6.mjs";
import "./sets-9-10.mjs";

// ชุด 11 ---------------------------------------------------------------
T[151] = async (p, check) => {
  const t = await SRC("src/styles/app/graph.css");
  check(
    "151 หัวไฟล์ graph.css ไม่บอกว่าทุกคลาสอยู่ใต้ .ag แล้ว และเตือนว่าชื่อกลางห้ามตั้งซ้ำ",
    !t.includes("ทุกคลาสอยู่ใต้ .ag ไม่กระทบหน้าอื่น") && t.includes("ห้ามตั้งซ้ำในหน้าอื่น"),
    t.slice(0, 300),
  );
};
T[154] = async (p, check) => {
  const r = await p.evaluate(() => {
    const z = (cls, attr) => {
      const d = document.createElement("div");
      if (attr) {
        const w = document.createElement("div");
        w.setAttribute(attr, "");
        w.append(d);
        document.body.append(w);
      } else document.body.append(d);
      d.className = cls;
      const v = Number(getComputedStyle(d).zIndex);
      (attr ? d.parentElement : d).remove();
      return v;
    };
    const v = (n) => Number(getComputedStyle(document.documentElement).getPropertyValue(n));
    return {
      thumb: Number(getComputedStyle(document.querySelector(".ovthumb")).zIndex),
      crop: z("cropfull"),
      cropbar: z("cropfullbar"),
      pad: z("padrgb", "data-colorpick"),
      over: v("--z-over"),
      pick: v("--z-pick"),
      viewer: v("--z-viewer"),
      toast: v("--z-toast"),
    };
  });
  check(
    "154 หน้าครอปเต็มจอและแถบอยู่เหนือหน้าต่างซ้อน แถบเลื่อนลอยอยู่ใต้ตัวดูรูป กล่องสีใช้ชั้นกลาง",
    r.crop > r.over &&
      r.cropbar > r.crop &&
      r.cropbar < r.viewer &&
      r.thumb < r.viewer &&
      r.thumb > r.cropbar &&
      r.pad === r.pick,
    JSON.stringify(r),
  );
};
T[156] = async (p, check) => {
  const t = await SRC("src/styles/app/convert-panel.css"),
    g = (await SRC("src/styles/app/graph.css")) + (await SRC("src/styles/app/graph-zoom.css")),
    gl = (await SRC("src/styles/app/graph-layout.css")) + (await SRC("src/styles/app/graph-foot.css"));
  const n = (s, re) => (s.match(re) ?? []).length;
  const r = {
    ddgroup: n(t, /^\.menu \.ddgroup \{/gm),
    ddsub: n(t, /^\.menu \.ddsub \{/gm),
    plothead: n(g + gl, /^\.plothead \{/gm),
    agfoot: n(g + gl, /^\.agfoot \{/gm),
  };
  const cs = await p.evaluate(() => {
    const m = document.createElement("div");
    m.className = "menu";
    m.innerHTML =
      '<div class="ddgroup">ก</div><div class="ddsub">ข</div><div class="plothead"></div><div class="ddsub">ค</div>';
    document.body.append(m);
    const g = getComputedStyle(m.children[0]),
      s = getComputedStyle(m.children[3]),
      h = getComputedStyle(m.children[2]);
    const o = {
      g: [g.fontSize, g.borderTopWidth, g.marginTop, g.paddingTop],
      s: [s.fontSize, s.borderTopWidth, s.paddingTop, s.fontWeight],
      h: [h.flexWrap, h.containerType],
    };
    m.remove();
    return o;
  });
  check(
    "156 หัวกลุ่มกับหัวย่อยของรายการ และ .plothead .agfoot ประกาศที่เดียว",
    r.ddgroup === 1 && r.ddsub === 1 && r.plothead === 1 && r.agfoot === 1,
    JSON.stringify(r),
  );
  check(
    "156 ค่าสุดท้ายเท่าเดิม หัวกลุ่ม 13.5 เส้น 2 หัวย่อย 13 เส้น 1 หัวกราฟไม่ตัดบรรทัด",
    JSON.stringify(cs) ===
      JSON.stringify({
        g: ["13.5px", "2px", "6px", "9px"],
        s: ["13px", "1px", "7px", "700"],
        h: ["nowrap", "inline-size"],
      }),
    JSON.stringify(cs),
  );
};
T[158] = async (p, check) => {
  await nav(p, "บิตเรต");
  await wait(p, 300);
  await nav(p, "เสียงและซับ");
  await wait(p, 300);
  await p.evaluate(() => {
    const d = document.createElement("div");
    d.id = "t158";
    d.style.cssText = "position:fixed;left:300px;top:200px;z-index:999;background:#fff;padding:10px;width:260px";
    d.innerHTML =
      '<div class="avm-card" id="a1" style="height:50px">ได้</div><div class="avm-card on" id="a2" aria-disabled="true" style="height:50px;margin-top:8px">ไม่ได้</div><div class="avm-card" id="a3" aria-disabled="true" style="height:50px;margin-top:8px">ไม่ได้ไม่เลือก</div><div class="brn-zoom" style="margin-top:8px"><button class="icon-btn" id="z1" disabled>+</button><button class="icon-btn" id="z2">+</button></div>';
    document.body.append(d);
  });
  const st = (id) =>
    p.evaluate((i) => {
      const c = getComputedStyle(document.getElementById(i));
      return `${c.borderTopColor} ${c.backgroundColor} ${c.color}`;
    }, id);
  const hov = async (id) => {
    const b = await p.evaluate((i) => {
      const r = document.getElementById(i).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, id);
    await p.mouse.move(b.x, b.y);
    await wait(p, 300);
    const v = await st(id);
    await p.mouse.move(5, 5);
    await wait(p, 300);
    return v;
  };
  const r = {};
  for (const id of ["a1", "a2", "a3", "z1", "z2"]) {
    r[id] = [await st(id), await hov(id)];
  }
  await p.evaluate(() => document.getElementById("t158").remove());
  check(
    "158 การ์ดวิธีที่กดได้ ชี้แล้วเปลี่ยน · ที่กดไม่ได้ทั้งตัวที่เลือกและไม่ได้เลือก ชี้แล้วคงหน้าตาเดิม",
    r.a1[0] !== r.a1[1] && r.a2[0] === r.a2[1] && r.a3[0] === r.a3[1],
    JSON.stringify({ a1: r.a1, a2: r.a2, a3: r.a3 }),
  );
  check(
    "158 ปุ่มซูมหน้าบิตเรตที่กดไม่ได้ ชี้แล้วไม่ขึ้นพื้นเหมือนตัวที่กดได้",
    r.z2[0] !== r.z2[1] && r.z1[0] === r.z1[1],
    JSON.stringify({ z1: r.z1, z2: r.z2 }),
  );
};
T[159] = async (p, check) => {
  await nav(p, "บิตเรต");
  await wait(p, 300);
  const t = await SRC("src/styles/bitrate.css"),
    a = await SRC("src/styles/av.css");
  const n = (re) => (t.match(re) ?? []).length;
  const r = {
    kv: n(/^\.brn-kv \{/gm),
    kvdd: n(/^\.brn-kv dd \{/gm),
    pin: n(/^\.brn-pin \{/gm),
    classic: n(/^\.brn-classic \{/gm),
    vz: n(/^\.brn-vz \{/gm),
    vzval: n(/^\.brn-vzval \{/gm),
  };
  check(
    "159 bitrate.css ประกาศ .brn-kv .brn-pin .brn-classic .brn-vz .brn-vzval ที่เดียว",
    Object.values(r).every((v) => v === 1),
    JSON.stringify(r),
  );
  check(
    "159 หัวไฟล์ av.css กับ bitrate.css บอกตรงกับของจริงว่ายังมีชื่อกลางที่ใช้ร่วม",
    a.includes("ห้ามตั้งซ้ำในหน้าอื่น") && t.includes("ใช้ร่วมกับหน้ากราฟเสียงตั้งใจ"),
    "",
  );
  // ค่าสุดท้ายเท่าเดิม
  const cs = await p.evaluate(() => {
    const d = document.createElement("div");
    d.innerHTML =
      '<dl class="brn-kv"><dt>ก</dt><dd>ข</dd></dl><div class="brn-pin">ค</div><span class="brn-vzval">1</span><button class="brn-classic">ง</button>';
    document.body.append(d);
    const [kv, pin, vz, cl] = [...d.children].map((e) => getComputedStyle(e));
    const dd = getComputedStyle(d.querySelector("dd"));
    const o = {
      kv: kv.gridTemplateColumns.split(" ")[0],
      dd: dd.whiteSpace,
      pin: [pin.height, pin.paddingTop, pin.paddingLeft],
      vz: [vz.minWidth, vz.textAlign],
      cl: cl.width,
    };
    d.remove();
    return o;
  });
  check(
    "159 ค่าสุดท้ายหลังรวมกฎเท่าเดิม",
    cs.kv === "76px" &&
      cs.dd === "nowrap" &&
      cs.pin.join() === "46px,0px,10px" &&
      cs.vz.join() === "46px,right" &&
      cs.cl === "181px",
    JSON.stringify(cs),
  );
};

// ชุด 12 ---------------------------------------------------------------
T[42] = async (p, check) => {
  // รูปแรกที่ยังไม่กดใช้ ยกเลิกหน้าครอปแล้วการ์ดว่างเหมือนเดิม
  await posterWithImage(p, "D:\\รูปปก\\รูปแรก.jpg");
  await clickText(p, "ยกเลิก");
  await wait(p, 600);
  const empty = await p.evaluate(() => ({
    info: !!document.querySelector(".ppinfo"),
    drop: !!document.querySelector("[data-drop=poster]"),
  }));
  check("42 รูปแรกที่ยังไม่กดใช้ ยกเลิกหน้าครอปแล้วการ์ดว่างให้เลือกรูปใหม่", !empty.info && empty.drop, JSON.stringify(empty));
  // มีรูปที่กดใช้แล้ว ลากรูปใหม่มาวาง หน้าครอปขึ้น กดยกเลิก การ์ดต้องกลับเป็นรูปเดิม
  await pick(p, "D:\\รูปปก\\รูปเดิม.jpg");
  await click(p, "[data-drop=poster]");
  await p.waitForSelector("[data-use]");
  await wait(p, 300);
  await click(p, "[data-use]");
  await wait(p, 600);
  const name = () => p.evaluate(() => document.querySelector(".ppinfo")?.innerText.split("\n")[0] ?? null);
  const before = await name();
  await p.evaluate(() => {
    const r = document.querySelector(".ppinfo").getBoundingClientRect();
    window.__emit("tauri://drag-drop", { paths: ["D:\\รูปปก\\รูปใหม่.jpg"], position: { x: r.left + 20, y: r.top + 10 } });
  });
  await p.waitForSelector("[data-use]");
  await wait(p, 300);
  await clickText(p, "ยกเลิก");
  await wait(p, 600);
  const after = await name();
  const again = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("poster_restore"));
  check(
    "42 เปลี่ยนรูปแล้วยกเลิกหน้าครอป การ์ดกลับเป็นรูปที่กดใช้ไว้เดิม",
    before === "รูปเดิม.jpg" && after === "รูปเดิม.jpg" && again === false,
    JSON.stringify({ before, after, again }),
  );
};

T[47] = async (p, check) => {
  // ปกในไฟล์ทำภาพเล็กไม่ได้ ฝั่ง Rust ใส่ช่อง coverError แผงขวายังมีการ์ดสภาพไฟล์ และบอกปกเสียสั้น ๆ ต่อใต้
  const lib = await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_library"));
  const i = lib.movies.findIndex((x) => !x.missing && !x.error);
  const mv = lib.movies.map((x, k) =>
    k === i ? { ...x, coverError: "Invalid data found when processing input", thumb: null, thumb2: null } : x,
  );
  await p.evaluate(
    ([m, f]) => window.__emit("scan-finished", { movies: m, folders: f, scanning: false }),
    [mv, lib.folders],
  );
  await wait(p, 400);
  await p.evaluate(
    (n) => [...document.querySelectorAll(".book")].find((b) => b.dataset.movie === n)?.click(),
    lib.movies[i].name,
  );
  await wait(p, 400);
  await p.evaluate(() => document.querySelector("[data-cover-error]")?.scrollIntoView({ block: "center" }));
  await wait(p, 200);
  const r = await p.evaluate(() => {
    const pane = document.querySelector("[data-cover-error]")?.parentElement;
    return {
      card: document.querySelector("[data-cover-error]")?.innerText ?? null,
      stats: pane ? [...pane.querySelectorAll(":scope > .stat")].length : 0,
      err: document.body.innerText.includes("อ่านข้อมูลไฟล์ไม่ได้"),
    };
  });
  check(
    "47 ปกเสียขึ้นการ์ดทำภาพปกไม่ได้ ไม่ขึ้นว่าอ่านข้อมูลไฟล์ไม่ได้ การ์ดสภาพไฟล์ยังอยู่",
    !!r.card && r.card.includes("ทำภาพปกไม่ได้") && !r.err && r.stats >= 2,
    JSON.stringify(r),
  );
};

// ชุด 14 ---------------------------------------------------------------
T[107] = async (p, check) => {
  // ฝั่ง Rust บอกว่าช่วงสั้นกว่าขนาด FFT · หน้าความถี่เฉลี่ยบอกว่าสั้นเกินและต้องยาวเท่าไร บรรทัดเดียวเท่าเดิม
  await graphOpen(p, MOVIE);
  await click(p, "[data-view=psd]");
  await wait(p, 1500);
  const h0 = await p.evaluate(
    () => document.querySelector("[data-psdchecks]")?.parentElement?.getBoundingClientRect().height ?? 0,
  );
  const line0 = await p.evaluate(
    () =>
      [...document.querySelectorAll(".small")].find((e) => e.innerText.includes("ช่วงที่เลือก"))?.getBoundingClientRect()
        .height ?? 0,
  );
  await over(
    p,
    "graph_psd",
    `const r = await window.__fxOverBase.graph_psd(a); return { ...r, short: true, need: a.req.size / r.rate };`,
  );
  // เปลี่ยนช่องที่ดู หน้าอ่านความถี่เฉลี่ยใหม่ผ่านคำสั่งที่สลับไว้
  await p.evaluate(() =>
    [...document.querySelectorAll(".psdch-seg button")].find((b) => !b.classList.contains("on"))?.click(),
  );
  await wait(p, 1800);
  const r = await p.evaluate(() => {
    const e = document.querySelector("[data-psdshort]");
    return e ? { t: e.innerText, h: e.getBoundingClientRect().height } : null;
  });
  const h1 = await p.evaluate(
    () => document.querySelector("[data-psdchecks]")?.parentElement?.getBoundingClientRect().height ?? 0,
  );
  check(
    "107 ช่วงสั้นกว่าขนาด FFT ขึ้นว่าสั้นเกินพร้อมความยาวที่ต้องใช้",
    !!r && r.t.includes("สั้นเกินไป") && /ความละเอียด [\d,]+ ต้องใช้ช่วงอย่างน้อย 0\.\d\d วินาที/.test(r.t),
    JSON.stringify(r),
  );
  check(
    "107 บรรทัดบอกสั้นเกินสูงเท่าบรรทัดเดิม หน้าไม่ขยับ",
    !!r && Math.abs(r.h - line0) < 1 && Math.abs(h1 - h0) < 1,
    JSON.stringify({ line0, h: r?.h, h0, h1 }),
  );
  // หน้าต่าง 1280 × 800 ยังบรรทัดเดียว
  await p.setViewportSize({ width: 1280, height: 800 });
  await wait(p, 600);
  const narrow = await p.evaluate(() => {
    const e = document.querySelector("[data-psdshort]");
    return e ? { h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).lineHeight) } : null;
  });
  await p.evaluate(() => document.querySelector("[data-psdshort]")?.scrollIntoView({ block: "center" }));
  await wait(p, 200);
  check(
    "107 ที่หน้าต่าง 1280 × 800 บรรทัดบอกสั้นเกินยังบรรทัดเดียว",
    !!narrow && narrow.h < narrow.lh * 1.5,
    JSON.stringify(narrow),
  );
};
T[108] = async (p, check) => {
  const t = await SRC("src/pages/graph/useGraphActions.ts"),
    a = await SRC("src/lib/api/graph.ts");
  check(
    "108 บันทึกรูปคลื่นส่งค่าไม่ต้องใช้ภาพความถี่ไปฝั่ง Rust",
    /graphApi\.window\([^)]*true, view === "wave"\)/.test(t) && a.includes("nospec"),
    "",
  );
};

// ชุด 15 ---------------------------------------------------------------
T[115] = async (p, check) => {
  // ลากโฟลเดอร์เข้าคิวแปลง ฝั่ง Rust ขยายเป็นไฟล์เสียง คิวได้ทุกไฟล์ ไม่ใช่แถวเดียวของโฟลเดอร์ · โฟลเดอร์ว่างขึ้นแถบแจ้ง ไม่เพิ่มแถว
  await over(
    p,
    "convert_expand",
    `window.__exp = a; return a.paths[0].endsWith("ว่าง") ? [] : ["D:\\\\อัลบั้ม\\\\01.flac", "D:\\\\อัลบั้ม\\\\02.flac", "D:\\\\อัลบั้ม\\\\03.flac"];`,
  );
  await nav(p, "กราฟเสียง");
  await wait(p, 300);
  await click(p, "[data-gmode=convert]");
  await wait(p, 400);
  const rows = () => p.evaluate(() => document.querySelectorAll("[data-qrow], .qrow, [data-qitem]").length);
  const before = await rows();
  await p.evaluate(() => window.__emit("tauri://drag-drop", { paths: ["D:\\อัลบั้ม"], position: { x: 900, y: 400 } }));
  await wait(p, 1500);
  const after = await rows();
  const exp = await p.evaluate(() => window.__exp);
  check(
    "115 ลากโฟลเดอร์ ได้แถวของไฟล์เสียงข้างในครบ ส่งนามสกุลเสียงไปให้ขยาย",
    after - before === 3 && exp?.exts?.includes("flac"),
    JSON.stringify({ before, after, exts: exp?.exts?.length }),
  );
  await p.evaluate(() =>
    window.__emit("tauri://drag-drop", { paths: ["D:\\โฟลเดอร์ว่าง"], position: { x: 900, y: 400 } }),
  );
  await wait(p, 800);
  const t = await toastText(p);
  check("115 โฟลเดอร์ไม่มีไฟล์เสียง ขึ้นแถบแจ้ง ไม่เพิ่มแถว", (await rows()) === after && !!t && t.includes("ไม่มีไฟล์เสียง"), t);
};

T[112] = async (p, check) => {
  // ส่งออกตารางผ่านกล่องเลือกที่บันทึกเสมอ ส่ง replace ให้ฝั่ง Rust เขียนตามชื่อที่เลือก · รูปกราฟฝั่ง Rust ใช้ค่า ask ของหน้าตั้งค่า
  const t = await SRC("src/pages/graph/usePsdDraw.tsx"),
    a = await SRC("src/lib/api/graph.ts");
  check(
    "112 ส่งออกตารางที่เลือกชื่อในกล่องของ Windows แล้ว ขอเขียนทับตามชื่อที่เลือก",
    /graphApi\.save\(where, null, [^;]*, true\)/.test(t) && /replace/.test(a),
    "",
  );
};
