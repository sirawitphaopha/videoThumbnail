// ภาพของระบบจำลองหน้าติดแท็ก แผ่นภาพของแผนที่ ภาพตรงเวลา และหนังบนชั้น (แยกจาก sim.mjs BUGS ข้อ 1231)
// ทุกภาพเป็นแผ่นสีกับตัวเลขเวลา ไม่มีหนังจริงและไม่มีรูปคน
/** รันในหน้าเว็บ วาดแผ่นภาพของแผนที่กับภาพตรงเวลา */
export function pictures() {
  const COLS = 10,
    ROWS = 10,
    PER = COLS * ROWS,
    // คีย์เฟรมห่างไม่เท่ากัน แบบหนังจริง
    GAP = 6.3;
  const stamp = (t) =>
    [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  const hue = (t) => (Math.floor(t / 540) * 67 + 20) % 360;
  const paint = (c, x, y, w, h, t) => {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, `hsl(${hue(t)} 42% 34%)`);
    g.addColorStop(1, `hsl(${hue(t) + 30} 48% 62%)`);
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
    c.fillStyle = "rgba(255,255,255,.55)";
    c.beginPath();
    c.arc(x + w * (0.2 + 0.6 * ((t % 60) / 60)), y + h * 0.42, h * 0.16, 0, 7);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `${Math.round(h * 0.2)}px Tahoma`;
    c.fillText(stamp(t), x + w * 0.42, y + h * 0.92);
  };
  const timesOf = (f) => {
    const out = [];
    for (let i = 0, t = 0; t < f.seconds - 0.1; i++, t = i * GAP + (i % 3) * 0.9) out.push(Number(t.toFixed(3)));
    return out;
  };
  const drawn = new Map();
  const sheetOf = async (f, n) => {
    const key = `${f.id}/${n}`;
    if (!drawn.has(key)) {
      const [w, h] = f.tile ?? [160, 90],
        times = timesOf(f).slice(n * PER, (n + 1) * PER),
        el = Object.assign(document.createElement("canvas"), { width: w * COLS, height: h * ROWS }),
        c = el.getContext("2d");
      times.forEach((t, i) => paint(c, (i % COLS) * w, Math.floor(i / COLS) * h, w, h, t));
      const blob = await new Promise((go) => el.toBlob(go, "image/jpeg", 0.8));
      drawn.set(key, { path: URL.createObjectURL(blob), times });
    }
    return drawn.get(key);
  };
  /* ภาพตรงเวลาของแผนที่เป็น JPEG แบบของจริง · ระบบจำลองของฉากส่ง SVG ซึ่งเบราว์เซอร์วาดใหม่ทุกครั้งที่เลื่อน วัดความลื่นแล้วโกหก
     ท้ายที่อยู่มีเลขเฟรม window.__scene.frameOf อ่านได้เหมือนเดิม */
  const shots = new Map();
  const shotOf = async (t, h) => {
    const key = `${t}/${h}`;
    if (!shots.has(key)) {
      const w = Math.round((h * 16) / 9),
        el = Object.assign(document.createElement("canvas"), { width: w, height: h });
      paint(el.getContext("2d"), 0, 0, w, h, t);
      const blob = await new Promise((go) => el.toBlob(go, "image/jpeg", 0.8));
      shots.set(key, `${URL.createObjectURL(blob)}#data-frame="${Math.round(t * 24)}"`);
    }
    return shots.get(key);
  };
  const under = Object.getOwnPropertyDescriptor(window, "__TAURI_INTERNALS__");
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    configurable: true,
    get: under.get,
    set(bridge) {
      under.set(bridge);
      const base = bridge.invoke;
      bridge.invoke = async (cmd, args) => {
        const got = await base(cmd, args);
        return cmd === "scene_strip" && args.id.startsWith("tagmap")
          ? Promise.all(args.times.map((t) => shotOf(t, args.height)))
          : got;
      };
    },
  });
  const poster = (f) => {
    const wide = Number(f.id.replace(/\D/g, "")) % 4 === 3,
      [w, h] = wide ? [446, 300] : [212, 300],
      at = hue(f.seconds * 7);
    return {
      url: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${at} 45% 40%)"/><circle cx="${w / 2}" cy="110" r="60" fill="#fff" opacity=".4"/><text x="16" y="270" font-size="30" font-family="Tahoma" fill="#fff">${f.name}</text></svg>`)}`,
      aspect: w / h,
    };
  };
  const movieOf = (f, like, dir) => {
    const p = poster(f);
    return {
      ...like,
      id: f.id,
      path: f.path,
      root: dir,
      name: f.name,
      ext: "mkv",
      duration: f.seconds,
      thumb: p.url,
      coverAspect: p.aspect,
      hasCover: true,
      linked: [],
      missing: !!f.missing,
    };
  };
  window.__tagPics = { COLS, ROWS, PER, movieOf, timesOf, sheetOf };
}
