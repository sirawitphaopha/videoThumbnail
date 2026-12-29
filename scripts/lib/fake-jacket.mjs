// ปกดีวีดีปลอมวาดด้วยโค้ด ใช้แทนปกจริงในหน้าลอง รายงาน และตัวตรวจ ปกจริงห้ามขึ้น git (BUGS ข้อ 1382)
// รันในหน้าเว็บ รับผืนวาดแล้วคืนตำแหน่งสัน · สัดส่วนเดียวกับปกกางจริง 800 x 538 หลัง สัน หน้า

const FILMS = [
  ["DEMO-001", "สถานีสุดท้ายก่อนฝนหยุด", "RAIN STATION", "#1d3b53", "#e0a458", "อรุณ พิมพ์ใจ", "Blue Harbor"],
  ["DEMO-002", "จดหมายถึงคนส่งนม", "THE MILKMAN LETTERS", "#c8553d", "#f5e3c0", "มาลี ศรีสวัสดิ์", "Blue Harbor"],
  ["DEMO-003", "ฤดูร้อนที่ไม่มีใครจำ", "NO ONE'S SUMMER", "#f2b5a7", "#8a2846", "นภา แสงทอง", "Blue Harbor"],
  ["LUMI-114", "เงาบนดาดฟ้า", "ROOFTOP SHADOW", "#171923", "#8fb8de", "ธิดา เรืองรอง", "Lumi Pictures"],
  ["LUMI-120", "ห้องสมุดเที่ยงคืน", "MIDNIGHT LIBRARY", "#2d2a4a", "#d6b3ff", "กานดา วงศ์ดี", "Lumi Pictures"],
  ["LUMI-131", "ร้านซ่อมนาฬิกาเก่า", "OLD CLOCK REPAIR", "#5b4636", "#f0d9a8", "วรรณา ทองคำ", "Lumi Pictures"],
  ["LUMI-140", "ทะเลอยู่ข้างหลังเรา", "SEA BEHIND US", "#0f6e76", "#f8f1df", "ปรียา ใจงาม", "Lumi Pictures"],
  ["KITE-07", "ว่าวตัวสุดท้าย", "LAST KITE", "#e9e4d8", "#c43b3b", "ชลธิชา มั่นคง", "Kite Film"],
  ["KITE-12", "คืนที่เมืองดับไฟ", "BLACKOUT NIGHT", "#0c0f14", "#ffcc4d", "สุดา พรหมมา", "Kite Film"],
  ["OPAL-221", "ชาถ้วยที่สาม", "THIRD CUP", "#6f8f6a", "#fdf6e6", "เมธินี แก้วใส", "Opal Media"],
  ["OPAL-233", "รถรางสายสีชมพู", "PINK TRAM LINE", "#e58aa5", "#4a1830", "รุ่งนภา อินทร์แก้ว", "Opal Media"],
  ["OPAL-240", "บ้านหลังที่เจ็ด", "SEVENTH HOUSE", "#3b4a2f", "#e8c07d", "พิมพ์ชนก สายชล", "Opal Media"],
];
export const FAKES = FILMS.map(([code, title, latin, base, ink, star, studio]) => ({
  code,
  title,
  latin,
  base,
  ink,
  star,
  studio,
}));

/** ตำแหน่งสันของปกปลอม เป็นสัดส่วนของความกว้างรูป แบบเดียวกับทะเบียนปก */
export const FAKE_SPINE = { x: 0.4744, w: 0.0513 };

const seeded = (n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

/** ภาพประกอบของปก วงกลม เส้น และแถบ ไม่ใช่รูปคน */
function scene(c, f, i, x, y, w, h) {
  const r = seeded(i * 977 + 31);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const g = c.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, f.base);
  g.addColorStop(1, `color-mix(in srgb, ${f.base} 62%, ${f.ink})`);
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  c.globalAlpha = 0.9;
  c.fillStyle = f.ink;
  const R = w * (0.22 + r() * 0.14);
  c.beginPath();
  c.arc(x + w * (0.35 + r() * 0.35), y + h * (0.3 + r() * 0.12), R, 0, 7);
  c.fill();
  for (let k = 0; k < 7; k++) {
    c.globalAlpha = 0.18 + r() * 0.4;
    c.fillStyle = k % 2 ? f.base : f.ink;
    c.beginPath();
    const top = y + h * (0.5 + k * 0.07);
    c.moveTo(x, top);
    for (let s = 0; s <= 24; s++)
      c.lineTo(x + (w * s) / 24, top + Math.sin(s * (0.3 + r() * 0.05) + k * 1.7) * h * 0.022);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.fill();
  }
  c.restore();
}

/** วาดปกกางหนึ่งใบเต็มผืน */
export function drawJacket(canvas, i, width = 2184) {
  const f = FAKES[i % FAKES.length],
    w = width,
    h = Math.round((width * 538) / 800),
    c = canvas.getContext("2d"),
    sx = w * FAKE_SPINE.x,
    sw = w * FAKE_SPINE.w,
    fx = sx + sw,
    fw = w - fx,
    font = (px, bold = 700) => `${bold} ${Math.round(px)}px Sarabun, "Leelawadee UI", sans-serif`;
  canvas.width = w;
  canvas.height = h;
  // หลัง
  c.fillStyle = f.base;
  c.fillRect(0, 0, w, h);
  scene(c, f, i + 40, w * 0.03, h * 0.05, sx - w * 0.06, h * 0.42);
  for (let k = 0; k < 3; k++) scene(c, f, i * 5 + k, w * 0.03 + k * (sx * 0.315), h * 0.5, sx * 0.29, h * 0.17);
  c.fillStyle = f.ink;
  c.font = font(h * 0.034);
  c.fillText(f.title, w * 0.03, h * 0.74);
  c.font = font(h * 0.021, 400);
  [
    "เรื่องราวของคนสองคนที่พบกันโดยบังเอิญในเมืองเล็ก",
    "และต้องเลือกว่าจะไปต่อด้วยกัน หรือปล่อยให้ฤดูผ่านไป",
    "ความยาว 118 นาที  เสียงไทย",
  ].forEach((t, k) => c.fillText(t, w * 0.03, h * (0.785 + k * 0.034)));
  c.fillStyle = "#fff";
  c.fillRect(sx - w * 0.115, h * 0.87, w * 0.09, h * 0.085);
  c.fillStyle = "#111";
  const bar = seeded(i + 5);
  for (let x = 0; x < w * 0.08;) {
    const b = 2 + bar() * 5;
    c.fillRect(sx - w * 0.11 + x, h * 0.88, b, h * 0.052);
    x += b + 2 + bar() * 5;
  }
  c.font = font(h * 0.013, 500);
  c.fillText(f.code, sx - w * 0.105, h * 0.948);
  // สัน
  c.fillStyle = `color-mix(in srgb, ${f.base} 84%, #000)`;
  c.fillRect(sx, 0, sw, h);
  c.fillStyle = f.ink;
  c.fillRect(sx, 0, sw, h * 0.075);
  c.save();
  c.translate(sx + sw / 2, h * 0.1);
  c.rotate(Math.PI / 2);
  c.textBaseline = "middle";
  c.font = font(sw * 0.5);
  c.fillText(f.title, 0, 0, h * 0.5);
  c.font = font(sw * 0.3, 500);
  c.fillText(f.star, h * 0.53, 0, h * 0.17);
  c.fillText(f.code, h * 0.72, 0, h * 0.15);
  c.restore();
  c.fillStyle = f.base;
  c.font = font(sw * 0.3);
  c.textAlign = "center";
  c.fillText(f.studio.split(" ")[0], sx + sw / 2, h * 0.045, sw * 0.86);
  // หน้า
  scene(c, f, i, fx, 0, fw, h);
  c.fillStyle = "#fff";
  c.shadowColor = "rgba(0,0,0,.55)";
  c.shadowBlur = h * 0.012;
  c.textAlign = "left";
  c.font = font(h * 0.062);
  c.fillText(f.title, fx + fw * 0.07, h * 0.8, fw * 0.86);
  c.font = font(h * 0.027, 500);
  c.fillText(f.latin, fx + fw * 0.07, h * 0.845, fw * 0.86);
  c.fillText(f.star, fx + fw * 0.07, h * 0.93, fw * 0.5);
  c.textAlign = "right";
  c.fillText(f.code, fx + fw * 0.93, h * 0.93, fw * 0.4);
  c.fillText(f.studio, fx + fw * 0.93, h * 0.06, fw * 0.5);
  c.shadowBlur = 0;
  c.textAlign = "left";
  return f;
}
