// ภาพเต็มจำลองของหน้าเฟรมในระบบจำลองหน้าโปรแกรมบนเว็บ (BUGS ข้อ 170) · เฉพาะเซิร์ฟเวอร์ทดสอบของ vite ไม่ติดไปกับตัวโปรแกรม
// ข้อมูลจำลองของ grab_full ใน docs/mockups/theme-live-app.html ตอบโฟลเดอร์ /__simgrab แล้วหน้าเฟรมเปิด /__simgrab/<เลขเฟรม>.png
// ที่นี่ตอบภาพ SVG ขนาด 1280 × 720 บอกเลขเฟรม (ภาพจริงของโปรแกรมเป็น PNG ขนาดเต็มที่ ffmpeg ถอด)
export default function simGrab() {
  return {
    name: "sim-grab",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__simgrab", (req, res) => {
        const n = Number((req.url ?? "").replace(/^\//, "").replace(/\.png.*$/, "")) || 0;
        const hue = (n * 7) % 360;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,22%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},55%,48%)"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/><text x="60" y="640" font-family="Tahoma,sans-serif" font-size="64" fill="#fff">ภาพเต็ม เฟรม ${n}</text></svg>`;
        res.setHeader("Content-Type", "image/svg+xml");
        res.end(svg);
      });
    },
  };
}
