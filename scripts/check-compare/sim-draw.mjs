// ตัววาดภาพของ Rust จำลองหน้าเทียบเฟรม เป็นภาพจุดจริง วัดตำแหน่งกับอ่านเลขเฟรมกลับมาได้ (แผน encode ชั้น 4.1) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// ทุกอย่างวางจากกลางภาพ ไฟล์ที่ตัดขอบดำออกจึงมีจุดเดียวกันอยู่ที่เดียวกัน · u คือหนึ่งจุดของภาพกว้าง 1920
//   เป้า 7 × 5 จุด กรอบนอกสีของไฟล์ ช่องขาว กลางสีบานเย็น จุดดำหกตำแหน่งเป็นรหัสของเป้านั้น · ในช่องขาวเหมือนกันทุกไฟล์ทุกเฟรม
//   แถบบิต 20 ช่อง เลขเฟรมของต้นฉบับ 19 บิตจากบิตต่ำสุด ช่องสุดท้ายทำให้จำนวนช่องขาวเป็นเลขคี่
//   ลายหมากรุกหนึ่งจุด ใต้เป้าทุกอัน ภาพถูกเกลี่ยหรือย่อแม้นิดเดียวกลายเป็นสีเทา
export const MARK = {
  stepX: 240,
  stepY: 216,
  cols: 3,
  rows: 2,
  frame: 42,
  white: 30,
  core: 14,
  bits: 19,
  cell: 32,
  strip: -340,
  check: { y: 52, w: 96, h: 16 },
  colors: [
    "#2f6fff",
    "#19b45a",
    "#ff8a1f",
    "#8a4dff",
    "#00b7c7",
    "#c7a100",
    "#d83a3a",
    "#7a7a7a",
    "#0b2c6b",
    "#6b3a0b",
  ],
};

export function simDraw(S, M) {
  /** ฉากละ 36 วินาที วนห้าแบบ ให้ cmp_pick เลือกมืด สว่าง เร็ว ได้จริง */
  const KINDS = ["even", "dark", "bright", "fast", "even"],
    LIGHT = { even: 34, dark: 7, bright: 72, fast: 40 };
  S.sceneOf = (seconds) => {
    const n = Math.floor(seconds / 36);
    return { n, kind: KINDS[n % KINDS.length] };
  };

  function backdrop(g, w, h, { frame, fps, coarse }) {
    const { n, kind } = S.sceneOf(frame / fps),
      hue = (n * 47) % 360,
      small = Object.assign(document.createElement("canvas"), {
        width: Math.max(2, Math.round(w / coarse)),
        height: Math.max(2, Math.round(h / coarse)),
      }),
      p = small.getContext("2d"),
      [W, H] = [small.width, small.height],
      sky = p.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `hsl(${hue} 45% ${LIGHT[kind]}%)`);
    sky.addColorStop(1, `hsl(${(hue + 40) % 360} 50% ${LIGHT[kind] * 0.55}%)`);
    p.fillStyle = sky;
    p.fillRect(0, 0, W, H);
    p.fillStyle = `hsl(${(hue + 20) % 360} 60% ${Math.min(92, LIGHT[kind] + 24)}%)`;
    p.beginPath();
    p.arc(W * (0.12 + ((frame % 240) / 240) * 0.76), H * 0.3, H * 0.07, 0, 7);
    p.fill();
    p.fillStyle = `hsl(${hue} 30% ${LIGHT[kind] * 0.35}%)`;
    p.beginPath();
    p.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 60)
      p.lineTo(x, H * (0.72 - 0.1 * Math.sin((x / W) * 9 + n) - 0.05 * Math.sin((x / W) * 23)));
    p.lineTo(W, H);
    p.fill();
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, w, h);
  }

  function target(g, x, y, code, color, u) {
    const box = (dx, dy, half, fill) => {
      g.fillStyle = fill;
      g.fillRect(x + (dx - half) * u, y + (dy - half) * u, 2 * half * u, 2 * half * u);
    };
    box(0, 0, M.frame, color);
    box(0, 0, M.white, "#fff");
    box(0, 0, M.core, "#f0f");
    [-22, 0, 22].forEach((dx, i) => {
      if ((code >> i) & 1) box(dx, -22, 5, "#000");
      if ((code >> (i + 3)) & 1) box(dx, 22, 5, "#000");
    });
  }

  /** ภาพหนึ่งใบ w h ขนาดของภาพ · base กว้างกี่จุดในต้นฉบับ · frame เลขเฟรมของต้นฉบับที่อยู่ในภาพ · file ลำดับสีของไฟล์ */
  function paint({ w, h, wide, frame, fps, file, coarse }) {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }),
      g = c.getContext("2d", { willReadFrequently: true }),
      u = wide / 1920,
      [cx, cy] = [w / 2, h / 2];
    backdrop(g, w, h, { frame, fps, coarse });
    g.fillStyle = "#fff";
    g.font = `700 ${Math.round(84 * u)}px Tahoma`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "#000";
    g.shadowBlur = 8 * u;
    g.fillText(String(frame), cx, cy + 108 * u);
    g.shadowBlur = 0;
    let code = 0;
    for (let r = -M.rows; r <= M.rows; r++)
      for (let k = -M.cols; k <= M.cols; k++) {
        const [x, y] = [cx + k * M.stepX * u, cy + r * M.stepY * u];
        if (y - M.frame * u >= 0 && y + M.frame * u <= h) target(g, x, y, code, M.colors[file % M.colors.length], u);
        code++;
        const [left, top] = [Math.round(x - M.check.w / 2), Math.round(y + M.check.y * u)];
        if (top < 0 || top + M.check.h > h) continue;
        g.fillStyle = "#000";
        g.fillRect(left, top, M.check.w, M.check.h);
        g.fillStyle = "#fff";
        for (let i = 0; i < M.check.w; i++)
          for (let j = i % 2; j < M.check.h; j += 2) g.fillRect(left + i, top + j, 1, 1);
      }
    const bits = Array.from({ length: M.bits }, (_, i) => Math.floor(frame / 2 ** i) % 2);
    bits.push(bits.reduce((a, b) => a + b) % 2 ? 0 : 1);
    bits.forEach((on, i) => {
      g.fillStyle = on ? "#fff" : "#000";
      g.fillRect(cx + (i - bits.length / 2) * M.cell * u, cy + M.strip * u, M.cell * u, M.cell * u);
    });
    return c;
  }
  /** รายละเอียดของภาพที่ทำไปแล้ว ค้นด้วยที่อยู่ · ตัวตรวจใช้ถามว่าภาพบนจอคือของไฟล์ไหน เฟรมไหน */
  S.made = new Map();
  const kept = new Map();
  const asUrl = async (canvas, about) => {
    const url = URL.createObjectURL(await new Promise((go) => canvas.toBlob(go, "image/png")));
    S.made.set(url, about);
    return url;
  };
  S.picture = (spec) => {
    const key = JSON.stringify(spec);
    if (!kept.has(key)) kept.set(key, asUrl(paint(spec), spec));
    return kept.get(key);
  };
  /** ภาพจุดต่าง · ขนาดไม่เท่ากันวางกลางตรงกัน */
  S.difference = (a, b, gain) => {
    const [A, B] = [a, b].map((url) => S.made.get(url));
    if (!A || !B) throw "ไม่พบภาพที่จะหาจุดต่าง";
    const c = Object.assign(document.createElement("canvas"), {
        width: Math.max(A.w, B.w),
        height: Math.max(A.h, B.h),
      }),
      g = c.getContext("2d"),
      put = (spec) => g.drawImage(paint(spec), (c.width - spec.w) / 2, (c.height - spec.h) / 2);
    g.fillRect(0, 0, c.width, c.height);
    put(A);
    g.globalCompositeOperation = "difference";
    put(B);
    const out = Object.assign(document.createElement("canvas"), { width: c.width, height: c.height }),
      o = out.getContext("2d");
    o.filter = `brightness(${gain})`;
    o.drawImage(c, 0, 0);
    return asUrl(out, { diff: [A.file, B.file], gain, w: c.width, h: c.height, wide: A.wide });
  };
}
