/* ชุดสไตล์กลางของกราฟหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944.4 พี่กัน "กราฟจืดมากกกกก")
   สีไล่โทนจากสีธีม แท่งปลายมน เส้นตารางจางแนวนอนอย่างเดียว ป้ายตัวเลขบนแท่ง เส้นค่าเฉลี่ย กล่องตอนชี้แบบการ์ดขาว
   แท่งงอกขึ้นทีละแท่งตอนเปิด · กราฟทุกตัวของหน้านี้ใช้ชุดนี้ชุดเดียว */
import type { NameRow } from "./dashChartKit";
import type { Chart, ChartArea, ChartType, Plugin, ScriptableContext } from "chart.js";

/** สีของธีมตอนนี้ อ่านจากตัวแปร CSS ของหน้า */
export function themeColors(el: Element) {
  const v = (n: string, f: string) => getComputedStyle(el).getPropertyValue(n).trim() || f;
  return {
    accent: v("--accent", "#c8406f"),
    ink: v("--txt2", "#6b4f5c"),
    strong: v("--txt", "#3a2430"),
    // สีชื่อนักแสดงทั้งโปรแกรม ตรงกับ .javact-name
    name: v("--accent-ink", "#8a2f55"),
    faint: v("--txt3", "#9a8590"),
    line: v("--line", "#f6e6ec"),
    win: v("--win", "#ffffff"),
    font: v("--font", "Sarabun, sans-serif"),
  };
}
export type C = ReturnType<typeof themeColors>;

/** สีธีมเป็น rgba ตามความทึบ รับรหัสสีแบบ # หรือ rgb() */
export function alpha(color: string, a: number): string {
  const hex = color.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) {
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const rgb = color
    .match(/rgba?\(([^)]+)\)/)?.[1]
    ?.split(",")
    .slice(0, 3)
    .join(",");
  return rgb ? `rgba(${rgb}, ${a})` : color;
}

/** ไล่สีในพื้นที่กราฟ ตั้งจากบนลงล่างหรือจากซ้ายไปขวา */
function fade(chart: Chart, area: ChartArea, from: string, to: string, horiz: boolean): CanvasGradient {
  const g = horiz
    ? chart.ctx.createLinearGradient(area.left, 0, area.right, 0)
    : chart.ctx.createLinearGradient(0, area.bottom, 0, area.top);
  g.addColorStop(0, to);
  g.addColorStop(1, from);
  return g;
}

/** สีแท่ง แท่งค่าสูงสุดเข้มเต็ม แท่งอื่นไล่จางลงฐาน */
export function barFill(c: C, data: number[], horiz = false) {
  const max = Math.max(...data);
  return (ctx: ScriptableContext<"bar">) => {
    const { chart } = ctx;
    const area = chart.chartArea;
    if (!area) return c.accent;
    const top = data[ctx.dataIndex] === max ? 1 : 0.72;
    return fade(chart, area, alpha(c.accent, top), alpha(c.accent, top * 0.35), horiz);
  };
}

/** พื้นใต้เส้นไล่จางลงฐาน */
export function areaFill(c: C) {
  return (ctx: ScriptableContext<"line">) => {
    const area = ctx.chart.chartArea;
    return area ? fade(ctx.chart, area, alpha(c.accent, 0.38), alpha(c.accent, 0), false) : alpha(c.accent, 0.2);
  };
}

/** แกนแบบเรียบ ไม่มีเส้นขอบ เส้นตารางจางเส้นประเฉพาะแกนค่า */
export function axes(c: C, value: "x" | "y" = "y") {
  const quiet = {
    grid: { display: false },
    border: { display: false },
    ticks: { color: c.faint, padding: 6, maxRotation: 0, autoSkipPadding: 10 },
  };
  const ruled = {
    beginAtZero: true,
    grid: { color: alpha(c.ink, 0.12), drawTicks: false },
    border: { display: false, dash: [3, 4] },
    ticks: { color: c.faint, padding: 8, maxTicksLimit: 5 },
  };
  return value === "y" ? { x: quiet, y: ruled } : { x: ruled, y: quiet };
}

/** กล่องตอนชี้ การ์ดขาวขอบจาง ตัวเลขสีธีม */
export function tip(c: C) {
  return {
    backgroundColor: c.win,
    titleColor: c.strong,
    bodyColor: c.accent,
    borderColor: alpha(c.ink, 0.18),
    borderWidth: 1,
    padding: { x: 12, y: 9 },
    cornerRadius: 10,
    displayColors: false,
    caretSize: 6,
    titleFont: { weight: 600 as const, size: 13 },
    bodyFont: { weight: 700 as const, size: 14 },
  };
}

/** แท่งงอกขึ้นทีละแท่ง */
export const grow = {
  duration: 900,
  easing: "easeOutQuart" as const,
  delay: (ctx: { type: string; mode: string; dataIndex: number }) =>
    ctx.type === "data" && ctx.mode === "default" ? ctx.dataIndex * 40 : 0,
};

declare module "chart.js" {
  interface PluginOptionsByType<TType extends ChartType> {
    /** เขียนตัวเลขบนปลายแท่ง */
    valueTag?: { on: boolean; unit?: string; color?: string };
    /** ชื่อสองบรรทัดบนแกนแนวตั้ง บรรทัดบนชื่อหลัก บรรทัดล่างตัวเล็ก */
    nameTicks?: { rows: NameRow[]; color: string; faint: string };
    /** ไอคอนเหนือป้ายแต่ละแฉกของกราฟวงกลม เป็นเส้น SVG ในกรอบ 24 */
    pointIcons?: { paths: string[]; color: string; size?: number; labels?: string[]; text?: string };
    cupTicks?: { on: boolean };
    spanHover?: { color: string };
    /** เส้นค่าเฉลี่ยแนวตั้ง ตำแหน่งเป็นเลขกลุ่มแบบมีทศนิยม */
    meanLine?: { at: number; color: string; medianColor?: string; median?: number; text?: string; medianText?: string };
  }
}

/** ตัวเลขบนปลายแท่ง ข้ามแท่งที่เป็นศูนย์ */
export const valueTag: Plugin = {
  id: "valueTag",
  afterDatasetsDraw(chart, _a, opts: { on?: boolean; unit?: string; color?: string }) {
    if (!opts.on) return;
    const { ctx } = chart;
    const horiz = chart.options.indexAxis === "y";
    ctx.save();
    ctx.font = `600 11px ${chart.options.font?.family ?? "sans-serif"}`;
    ctx.fillStyle = opts.color ?? "#555";
    chart.getDatasetMeta(0).data.forEach((el, i) => {
      const raw = chart.data.datasets[0]?.data[i];
      const n = typeof raw === "number" ? raw : 0;
      if (!n) return;
      const p = el.getProps(["x", "y"], true) as { x: number; y: number };
      const text = `${n}${opts.unit ?? ""}`;
      if (horiz) {
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(text, p.x + 6, p.y);
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(text, p.x, p.y - 4);
      }
    });
    ctx.restore();
  },
};

/** เส้นประค่าเฉลี่ยพร้อมป้ายเม็ดยา */
/** สีตรงข้ามบนวงล้อสี หมุนสีธีมไปครึ่งวง คงความอิ่มและความสว่างเดิม ใช้กับเส้นมัธยฐาน
   ป้ายใน adult-dash.css คิดแบบเดียวกัน (BUGS ข้อ 946 พี่กัน "ทำไมไม่เอาสีตรวข้าม") */
export function opposite(color: string): string {
  const m = /(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/.exec(color);
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  const [r, g, b] = hex?.[1]
    ? [0, 2, 4].map((i) => Number.parseInt(hex[1]?.slice(i, i + 2) ?? "0", 16) / 255)
    : m
      ? [m[1], m[2], m[3]].map((v) => Number(v) / 255)
      : [0.7, 0.27, 0.43];
  const R = r ?? 0,
    G = g ?? 0,
    B = b ?? 0;
  const max = Math.max(R, G, B),
    min = Math.min(R, G, B),
    l = (max + min) / 2,
    d = max - min;
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return `hsl(${Math.round((h * 60 + 360 + 180) % 360)} ${Math.round(sat * 100)}% ${Math.round(l * 100)}%)`;
}

export const meanLine: Plugin = {
  id: "meanLine",
  // เส้นประค่าเฉลี่ย เส้นจุดมัธยฐาน มีคำกำกับติดปลายบนของเส้น เฉลี่ยอยู่ซ้าย มัธยฐานอยู่ขวา ไม่ทับกัน
  // (BUGS ข้อ 946 พี่กัน "ไม่สวย เอาคำว่าเฉลี่ยกับมัธยฐานใส่ด้วยสิ เเละเอา sd ออก")
  afterDatasetsDraw(
    chart,
    _a,
    opts: { at?: number; color?: string; medianColor?: string; median?: number; text?: string; medianText?: string },
  ) {
    if (opts.at === undefined) return;
    const x = chart.scales.x;
    const area = chart.chartArea;
    if (!x || !area) return;
    const px = (at: number) => {
      const lo = Math.floor(at);
      return x.getPixelForValue(lo) + (x.getPixelForValue(lo + 1) - x.getPixelForValue(lo)) * (at - lo);
    };
    const color = opts.color ?? "#c8406f";
    const { ctx } = chart;
    ctx.save();
    // มัธยฐานสีตรงข้ามกับสีธีมบนวงล้อสี แยกจากเส้นเฉลี่ย (พี่กัน "ควรเอาคนละสี" · "ทำไมไม่เอาสีตรวข้าม")
    const line = (at: number, dash: number[], text: string | undefined, side: 1 | -1, color: string) => {
      const p = px(at);
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p, area.top - 18);
      ctx.lineTo(p, area.bottom);
      ctx.stroke();
      if (!text) return;
      ctx.font = `700 11.5px ${chart.options.font?.family ?? "sans-serif"}`;
      const w = ctx.measureText(text).width;
      // ชิดซ้ายหรือขวาของเส้น ถ้าล้นขอบกราฟสลับไปอีกข้าง
      let s = side;
      if (s < 0 && p - 6 - w < area.left) s = 1;
      if (s > 0 && p + 6 + w > area.right) s = -1;
      // คำอยู่เหนือพื้นที่กราฟ ในช่องที่เว้นไว้ด้านบน เส้นกราฟไม่ทับ (พี่กัน "บัง")
      ctx.textBaseline = "bottom";
      ctx.textAlign = s < 0 ? "right" : "left";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#fff";
      ctx.strokeText(text, p + s * 5, area.top - 4);
      ctx.fillStyle = color;
      ctx.fillText(text, p + s * 5, area.top - 4);
    };
    const mL = opts.median !== undefined && opts.median < opts.at;
    if (opts.median !== undefined)
      line(opts.median, [1.5, 3.5], opts.medianText, mL ? -1 : 1, opts.medianColor ?? opposite(color));
    line(opts.at, [6, 4], opts.text, mL ? 1 : -1, color);
    ctx.restore();
  },
};

/** ชื่อสองบรรทัดชิดขวาหน้าแกนแนวตั้ง แทนป้ายแกนเดิมที่ซ่อนสีไว้ (ข้อ 944.6 โรมันจิบน ญี่ปุ่นตัวเล็กล่าง) */
export const nameTicks: Plugin = {
  id: "nameTicks",
  afterDraw(chart, _a, opts: { rows?: NameRow[]; color?: string; faint?: string }) {
    const rows = opts.rows;
    const y = chart.scales.y;
    if (!rows || !y) return;
    const { ctx } = chart;
    const family = chart.options.font?.family ?? "sans-serif";
    const right = y.right - 8;
    ctx.save();
    // เลขอันดับวาดเป็นคอลัมน์ชิดขวาหน้าชื่อที่ยาวที่สุด เลขทุกแถวจึงเรียงตรงกัน (BUGS ข้อ 949.1 พี่กัน "เอาเเค่ตัวเลข เรียงกันได้ไหม")
    ctx.font = `700 12px Roboto, ${family}`;
    const widest = Math.max(0, ...rows.map(([main]) => ctx.measureText(main).width));
    const rankX = right - widest - 10;
    ctx.textAlign = "right";
    rows.forEach(([main, sub, rank], i) => {
      const py = y.getPixelForValue(i);
      ctx.textBaseline = "alphabetic";
      // ชื่อนักแสดง Roboto ตัวหนา แบบทุกจุดในโปรแกรม (BUGS ข้อ 946 พี่กัน "roboto เเล้สีตามโปรแกรม")
      ctx.font = `700 12px Roboto, ${family}`;
      ctx.fillStyle = opts.color ?? "#444";
      ctx.fillText(main, right, py + (sub ? -1 : 4));
      if (rank !== undefined) ctx.fillText(String(rank), rankX, py + (sub ? -1 : 4));
      if (sub) {
        ctx.font = `400 10px ${family}`;
        ctx.fillStyle = opts.faint ?? "#999";
        ctx.textBaseline = "top";
        ctx.fillText(sub, right, py + 2);
      }
    });
    ctx.restore();
  },
};

/** ไอคอนเหนือป้ายของกราฟวงกลมแบบมีแฉก ป้ายเว้นบรรทัดบนว่างไว้ให้ไอคอน (ข้อ 944.8 ไอคอนราศี) */
export const pointIcons: Plugin = {
  id: "pointIcons",
  // วาดไอคอนกับชื่อราศีเองบนวงกลมรัศมีเดียวกันทุกราศี ระยะห่างเท่ากันรอบวง
  // Chart.js จัดป้ายตามมุมจอ ซ้ายขวาถูกดันออกห่างกว่าบนล่าง (BUGS ข้อ 946 พี่กัน "ชื่อมันควรกลมนี่ มังกร กับธนูห่างกันเกินไป")
  afterDraw(chart, _a, opts: { paths?: string[]; color?: string; size?: number; labels?: string[]; text?: string }) {
    const paths = opts.paths;
    const r = chart.scales.r as unknown as
      { xCenter: number; yCenter: number; drawingArea: number; getIndexAngle: (i: number) => number } | undefined;
    if (!paths || !r?.getIndexAngle) return;
    const { ctx } = chart;
    const size = opts.size ?? 15;
    const step = (Math.PI * 2) / paths.length;
    const ring = r.drawingArea + size;
    ctx.save();
    paths.forEach((d, i) => {
      const a = r.getIndexAngle(i) + step / 2 - Math.PI / 2;
      const x = r.xCenter + Math.cos(a) * ring;
      const y = r.yCenter + Math.sin(a) * ring;
      ctx.save();
      ctx.strokeStyle = opts.color ?? "#c8406f";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.translate(x - size / 2, y - size);
      ctx.scale(size / 24, size / 24);
      ctx.stroke(new Path2D(d));
      ctx.restore();
      const t = opts.labels?.[i];
      if (t) {
        ctx.fillStyle = opts.text ?? "#555";
        ctx.font = `13px ${chart.options.font?.family ?? "sans-serif"}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(t, x, y + 3);
      }
    });
    ctx.restore();
  },
};

/** สีวงคัพจากคลาส cupdot ของการ์ดนักแสดง (jav-actress.css) อ่านจากหน้าจริง สีตรงกันทุกที่ */
function cupTone(letter: string): { bg: string; fg: string; line: string } {
  const el = document.createElement("span");
  el.className = "cupdot cup-" + (letter > "H" ? "H" : letter);
  el.style.position = "absolute";
  el.style.visibility = "hidden";
  document.body.appendChild(el);
  const cs = getComputedStyle(el);
  const t = { bg: cs.backgroundColor, fg: cs.color, line: cs.borderTopColor };
  el.remove();
  return t;
}

/** ตัวอักษรคัพใต้แท่งในวงสีแบบการ์ดนักแสดง (BUGS ข้อ 946 พี่กัน "ใส่สีด้วย") */
export const cupTicks: Plugin = {
  id: "cupTicks",
  afterDraw(chart, _a, opts: { on?: boolean }) {
    const x = chart.scales.x;
    if (!opts.on || !x) return;
    const labels = (chart.data.labels ?? []).map(String);
    const { ctx } = chart;
    ctx.save();
    ctx.font = `700 12px ${chart.options.font?.family ?? "sans-serif"}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    labels.forEach((l, i) => {
      const t = cupTone(l);
      const cx = x.getPixelForTick(i);
      const cy = x.top + 16;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fillStyle = t.bg;
      ctx.fill();
      ctx.strokeStyle = t.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = t.fg;
      ctx.fillText(l, cx, cy + 0.5);
    });
    ctx.restore();
  },
};

/** ชี้แท่งช่วงที่เล่น แท่งนั้นหนาขึ้นทีละนิดใน 0.2 วินาทีและเข้มขึ้น วาดทับแท่งเดิม
   Chart.js วาดขอบไว้ด้านในแท่ง ขยายแท่งจริงด้วยขอบไม่ได้ (BUGS ข้อ 946 พี่กัน "ชี้เเล้วไม่เห้นเปลี่ยนสีเลย") */
export const spanHover: Plugin = {
  id: "spanHover",
  afterDatasetsDraw(chart, _a, opts: { color?: string }) {
    if (!opts.color) return;
    const st = chart as unknown as { $spanHover?: { i: number; t0: number } };
    const hit = chart.getActiveElements()[0];
    if (!hit) {
      st.$spanHover = undefined;
      return;
    }
    if (st.$spanHover?.i !== hit.index) st.$spanHover = { i: hit.index, t0: performance.now() };
    const t = Math.min(1, (performance.now() - (st.$spanHover?.t0 ?? 0)) / 200);
    const e = 1 - (1 - t) ** 3;
    const p = hit.element.getProps(["x", "y", "base", "height"], true) as {
      x: number;
      y: number;
      base: number;
      height: number;
    };
    const h = p.height + 8 * e;
    const left = Math.min(p.x, p.base) - 2 * e;
    const w = Math.abs(p.x - p.base) + 4 * e;
    const { ctx } = chart;
    ctx.save();
    ctx.fillStyle = opts.color;
    ctx.shadowColor = opts.color;
    ctx.shadowBlur = 10 * e;
    ctx.beginPath();
    ctx.roundRect(left, p.y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.restore();
    if (t < 1) requestAnimationFrame(() => chart.draw());
  },
};
