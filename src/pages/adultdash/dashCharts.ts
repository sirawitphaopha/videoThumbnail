/* ชุดกราฟของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944 944.4) · แต่ละกราฟคืนค่าตั้งของ Chart.js กับรายชื่อของแต่ละกลุ่ม
   กดกลุ่มไหนหน้าขึ้นรายชื่อของกลุ่มนั้น · หัวกราฟมีประโยคสรุปสั้น ใต้กราฟบอกว่าคิดจากกี่คน ขาดข้อมูลกี่คน
   สไตล์ทุกกราฟมาจาก chartStyle.ts */
import type { ChartConfiguration } from "chart.js";
import {
  activeSpan,
  ageAt,
  bins,
  byLabel,
  CUPS,
  debutAge,
  ZODIAC,
  ZODIAC_TH,
  nameOf,
  type DashActress,
} from "../../lib/actressStats";
import { alpha, axes, grow, tip, type C } from "./chartStyle";
import { amberRed, area, bars, edge, marks, names, peak, rankLabel, statLegend, stats, twoLine } from "./dashChartKit";
import { ZODIAC_PATHS } from "./zodiacIcons";

export type DashChart = {
  key: string;
  title: string;
  /** ประโยคสรุปใต้หัวกราฟ */
  insight: string;
  /** ป้ายกลุ่มที่กดได้ ไว้ตั้งหัวรายชื่อ */
  labels: string[];
  groups: DashActress[][];
  used: number;
  missing: number;
  make: (c: C) => ChartConfiguration;
  height?: number;
  /** ซูมกับลากได้ */
  zoom?: boolean;
  /** ป้ายอธิบายความหมายของจุดหรือสี ใต้หัวกราฟ [ชนิดป้าย, ข้อความ] */
  legend?: [string, string][];
};

/** ข้อมูลร่วมของทุกกราฟ เตรียมครั้งเดียว */
type Ctx = ReturnType<typeof prepare>;

function prepare(list: DashActress[], now: Date) {
  const n = list.length;
  const year = now.getFullYear();
  const height = bins(list, (a) => (a.height && a.height > 120 ? a.height : null), 5, " cm");
  const ages = list.flatMap((a) => {
    const v = ageAt(a.birth, now);
    return v === null ? [] : [v];
  });
  const age = bins(list, (a) => ageAt(a.birth, now), 2, " ปี");
  const debut = bins(list, debutAge, 1, " ปี");
  const cups = byLabel(list, (a) => (a.cup ?? "").toUpperCase(), CUPS);
  const zod = byLabel(list, (a) => a.zodiac ?? "", ZODIAC);
  const sized = list.filter((a) => a.height && a.bust);
  const top = [...list].sort((a, b) => b.movies - a.movies).slice(0, 15);
  const spans = top.flatMap((a) => {
    const s = activeSpan(a, year);
    return s ? [{ a, s }] : [];
  });
  const hs = stats(list.flatMap((a) => (a.height && a.height > 120 ? [a.height] : [])));
  const as = stats(ages);
  const aMean = as.mean;
  const used = (b: { missing: number }) => n - b.missing;
  // รอบอก เอว สะโพก ช่วงละ 2 cm (BUGS ข้อ 946 พี่กัน "เอว สะโพก ไม่มีกราฟเหรอ" · "ไปเพิ่ม")
  const girth = (["bust", "waist", "hip"] as const).map((k) => ({
    k,
    b: bins(list, (a) => (a[k] && a[k] > 30 ? a[k] : null), 2, " cm"),
    st: stats(list.flatMap((a) => (a[k] && a[k] > 30 ? [a[k]] : []))),
  }));
  return { n, year, height, ages, age, debut, cups, zod, sized, top, spans, hs, as, aMean, used, girth };
}

export function buildCharts(list: DashActress[], now: Date): DashChart[] {
  const x = prepare(list, now);
  return [...bodyCharts(x), ...girthCharts(x), ...lifeCharts(x)];
}

/** กราฟสัดส่วน ส่วนสูง คัพ ส่วนสูงกับรอบอก */
function bodyCharts({ n, height, cups, sized, hs, used }: Ctx): DashChart[] {
  return [
    {
      key: "height",
      title: "ส่วนสูง",
      insight: peak(height.labels, height.groups, used(height), "ส่วนมากสูง"),
      legend: statLegend(hs, "cm"),
      labels: height.labels,
      groups: height.groups,
      used: used(height),
      missing: height.missing,
      make: area(
        height.labels.map((l) => l.replace(" cm", "")),
        height.groups.map((g) => g.length),
        "คน",
        marks(height.labels, 5, hs),
      ),
    },
    {
      key: "cup",
      title: "คัพ",
      insight: peak(cups.labels, cups.groups, used(cups), "พบมากสุดคัพ"),
      // ขนาดคัพตามมาตรฐานชุดชั้นในญี่ปุ่น รอบอกลบรอบใต้อก A 10 cm เพิ่มทีละ 2.5 (BUGS ข้อ 946 พี่กัน "บอดว่า ABCD ขนาดเท่าไหร่")
      legend: [
        ["cup-n", "รอบอกลบรอบใต้อก ตามมาตรฐานญี่ปุ่น"],
        // ชนิดป้าย cup:ตัวอักษร วาดวงสีคัพแบบการ์ดนักแสดง (พี่กัน "abcde ขอวงสีเหมือนหน้ารายละเอียดนักแสดง")
        ...cups.labels.map((l, i): [string, string] => [
          `cup:${l}`,
          `${10 + i * 2.5 - 1.25}–${10 + i * 2.5 + 1.25} cm`,
        ]),
      ],
      labels: cups.labels,
      groups: cups.groups,
      used: used(cups),
      missing: cups.missing,
      make: (c) => {
        const cfg = bars(
          cups.labels,
          cups.groups.map((g) => g.length),
          "คน",
        )(c);
        // ตัวอักษรของ Chart.js โปร่งใส กันที่ไว้ วงสีวาดเองใน cupTicks
        const x = cfg.options?.scales?.x;
        if (x?.ticks) x.ticks.color = "transparent";
        if (cfg.options?.plugins) cfg.options.plugins.cupTicks = { on: true };
        return cfg;
      },
    },
    {
      key: "scatter",
      title: "ส่วนสูงกับรอบอก",
      insight: "จุดใหญ่คือคนที่มีเรื่องในคลังมาก",
      // สูงกว่าสองกล่องอายุทางขวารวมกัน 15% (676 → 777) กล่องอายุยืดตาม (BUGS ข้อ 946 พี่กัน "ลองเพิ่มความสูงอีก 15%")
      height: 777,
      zoom: true,
      legend: [
        ["dot-s", "จุดเล็กสีแอมเบอร์ มี 1 เรื่องในคลัง"],
        ["dot-l", `จุดใหญ่สีแดง มีหลายเรื่อง มากสุด ${Math.max(0, ...sized.map((a) => a.movies))} เรื่อง`],
        ["dot-d", "สีเข้ม หลายคนสูงและรอบอกเท่ากัน จุดซ้อนกัน"],
      ],
      labels: sized.map((a) => a.kanji),
      groups: sized.map((a) => [a]),
      used: sized.length,
      missing: n - sized.length,
      make: (c) => {
        const y = axes(c, "y").y;
        const most = Math.max(1, ...sized.map((a) => a.movies));
        return {
          type: "bubble",
          data: {
            datasets: [
              {
                data: sized.map((a) => ({ x: a.height ?? 0, y: a.bust ?? 0, r: 3 + Math.sqrt(a.movies) * 1.6 })),
                // แอมเบอร์ถึงแดงตามจำนวนเรื่อง เรื่องน้อยแอมเบอร์ เรื่องมากแดง (BUGS ข้อ 946 พี่กัน "ลองเปลี่ยนสีกรีาฟเป้นแอมเบอร์ปนเเดง")
                backgroundColor: sized.map((a) => amberRed(a.movies, most, 0.45)),
                borderColor: sized.map((a) => amberRed(a.movies, most, 0.95)),
                borderWidth: 1,
                hoverBackgroundColor: sized.map((a) => amberRed(a.movies, most, 1)),
              },
            ],
          },
          options: {
            animation: { duration: 900, easing: "easeOutQuart" },
            // เว้นบนให้ปุ่มซูม ไม่ทับจุดกับตัวเลขแกน (พี่กัน "บัง")
            layout: { padding: { top: 40 } },
            plugins: {
              legend: { display: false },
              tooltip: {
                ...tip(c),
                callbacks: {
                  title: (t) => {
                    const a = sized[t[0]?.dataIndex ?? 0];
                    return a ? `${nameOf(a)} (${a.kanji})` : "";
                  },
                  label: (t) => `สูง ${t.parsed.x} cm อก ${t.parsed.y} cm`,
                },
              },
            },
            scales: {
              // แกนจบที่ข้อมูลจริงเผื่อ 2 cm ไม่ยืดไปถึงเลขกลม ๆ ที่ไม่มีจุด (BUGS ข้อ 946 พี่กัน "ลดช่องไฟใหห้มากที่สุด")
              // เส้นตารางละเอียด ส่วนสูงทุก 2 cm รอบอกทุก 5 cm ขอบแกนลงเลขกลมตามระยะ (BUGS ข้อ 946 พี่กัน "เส้นกราฟขอละเอียด")
              x: {
                ...y,
                beginAtZero: false,
                ...edge(
                  sized.map((a) => a.height ?? 0),
                  2,
                ),
                ticks: { ...y.ticks, stepSize: 2, maxTicksLimit: 60, autoSkip: true, autoSkipPadding: 8 },
                title: { display: true, text: "ส่วนสูง (cm)", color: c.faint },
              },
              y: {
                ...y,
                beginAtZero: false,
                ...edge(
                  sized.map((a) => a.bust ?? 0),
                  5,
                ),
                ticks: { ...y.ticks, stepSize: 5, maxTicksLimit: 60 },
                title: { display: true, text: "รอบอก (cm)", color: c.faint },
              },
            },
          },
        };
      },
    },
  ];
}

const GIRTH_TH = { bust: "รอบอก", waist: "รอบเอว", hip: "รอบสะโพก" } as const;

/** กราฟรอบอก รอบเอว รอบสะโพก กราฟพื้นที่แบบส่วนสูง มีเส้นเฉลี่ยกับมัธยฐาน */
function girthCharts({ girth, used }: Ctx): DashChart[] {
  return girth.map(({ k, b, st }) => ({
    key: k,
    title: GIRTH_TH[k],
    insight: peak(b.labels, b.groups, used(b), "ส่วนมาก"),
    legend: statLegend(st, "cm"),
    labels: b.labels,
    groups: b.groups,
    used: used(b),
    missing: b.missing,
    make: area(
      b.labels.map((l) => l.replace(" cm", "")),
      b.groups.map((g) => g.length),
      "คน",
      marks(b.labels, 2, st),
    ),
  }));
}

/** กราฟอายุและอาชีพ อายุตอนนี้ อายุตอนเดบิวต์ ราศี 15 อันดับ ช่วงที่เล่น */
function lifeCharts({ n, year, age, debut, zod, top, spans, as, aMean, used }: Ctx): DashChart[] {
  return [
    {
      key: "age",
      title: "อายุตอนนี้",
      insight: aMean ? `อายุเฉลี่ย ${aMean.toFixed(1)} ปี` : "",
      legend: aMean ? statLegend(as, "ปี") : undefined,
      labels: age.labels,
      groups: age.groups,
      used: used(age),
      missing: age.missing,
      make: area(
        age.labels.map((l) => l.replace(" ปี", "")),
        age.groups.map((g) => g.length),
        "คน",
        aMean ? marks(age.labels, 2, as) : undefined,
      ),
    },
    {
      key: "debut",
      title: "อายุตอนเดบิวต์",
      insight: peak(debut.labels, debut.groups, used(debut), "เดบิวต์บ่อยสุดตอนอายุ"),
      labels: debut.labels,
      groups: debut.groups,
      used: used(debut),
      missing: debut.missing,
      height: 320,
      make: bars(
        debut.labels.map((l) => l.replace(" ปี", "")),
        debut.groups.map((g) => g.length),
        "คน",
      ),
    },
    {
      key: "zodiac",
      title: "ราศี",
      insight: peak(ZODIAC_TH, zod.groups, used(zod), "มากสุดราศี"),
      labels: ZODIAC_TH,
      groups: zod.groups,
      used: used(zod),
      missing: zod.missing,
      height: 320,
      make: (c) => {
        const data = zod.groups.map((g) => g.length);
        const max = Math.max(...data, 1);
        return {
          type: "polarArea",
          data: {
            labels: ZODIAC_TH,
            datasets: [
              {
                data,
                backgroundColor: data.map((v) => alpha(c.accent, 0.18 + (v / max) * 0.7)),
                borderColor: c.win,
                borderWidth: 2,
                hoverBackgroundColor: c.accent,
              },
            ],
          },
          options: {
            animation: { duration: 1000, easing: "easeOutQuart", animateRotate: true, animateScale: true },
            // เว้นที่บนล่างให้ไอคอนราศีแฉกบนสุดไม่โดนขอบตัด
            layout: { padding: { top: 12, bottom: 18 } },
            plugins: {
              legend: { display: false },
              tooltip: { ...tip(c), callbacks: { label: (t) => `${t.formattedValue} คน` } },
              pointIcons: { paths: ZODIAC_PATHS, color: c.accent, size: 18, labels: ZODIAC_TH, text: c.ink },
            },
            scales: {
              r: {
                grid: { color: alpha(c.ink, 0.1) },
                ticks: { display: false },
                angleLines: { display: false },
                // ป้ายของ Chart.js โปร่งใส กันที่รอบวงไว้ ตัวที่เห็นวาดเองใน pointIcons บนวงกลมเดียวกัน
                pointLabels: {
                  display: true,
                  centerPointLabels: true,
                  color: "transparent",
                  font: { size: 13 },
                  callback: (label: string) => [" ", label],
                },
              },
            },
          },
        };
      },
    },
    {
      key: "movies",
      title: "เรื่องในคลังมากสุด 15 อันดับ",
      insight: top[0] ? `อันดับหนึ่ง ${nameOf(top[0])} ${top[0].movies} เรื่อง` : "",
      labels: top.map((a) => a.kanji),
      groups: top.map((a) => [a]),
      used: n,
      missing: 0,
      height: 440,
      make: bars(
        top.map((a, i) => rankLabel(a, i + 1)),
        top.map((a) => a.movies),
        "เรื่อง",
        true,
        top.map((a, i) => twoLine(a, i + 1)),
      ),
    },
    {
      key: "span",
      title: "ช่วงที่เล่นของ 15 คนที่มีเรื่องในคลังมากสุด",
      insight: "แถบสีเข้มคือยังเล่นอยู่ถึงปีนี้",
      labels: spans.map((x) => x.a.kanji),
      groups: spans.map((x) => [x.a]),
      used: spans.length,
      missing: top.length - spans.length,
      height: 440,
      make: (c) => {
        const ax = axes(c, "x");
        return {
          type: "bar",
          data: {
            labels: spans.map((x) => twoLine(x.a)[0]),
            datasets: [
              {
                data: spans.map((x) => [x.s[0], x.s[1] + 1]),
                backgroundColor: spans.map((x) => (x.s[1] >= year ? c.accent : alpha(c.accent, 0.4))),
                borderRadius: 999,
                borderSkipped: false,
                maxBarThickness: 12,
              },
            ],
          },
          options: {
            indexAxis: "y",
            animation: grow,
            interaction: { mode: "nearest", axis: "y", intersect: false },

            plugins: {
              legend: { display: false },
              tooltip: { ...tip(c), callbacks: { label: (t) => `${spans[t.dataIndex]?.s.join("–") ?? ""}` } },
              nameTicks: { rows: spans.map((x) => twoLine(x.a)), color: c.name, faint: c.faint },
              // แท่งที่ชี้หนาขึ้นและเป็นสีไวน์เข้ม ไม่ใช่สีเดียวกับแท่งปกติ
              spanHover: { color: "#7a1d43" },
            },
            scales: {
              y: names(ax, true).y,
              x: {
                ...ax.x,
                beginAtZero: false,
                min: Math.min(...spans.map((x) => x.s[0])) - 1,
                max: year + 1,
                // ปีไม่มีจุลภาค
                // ทุกปีเมื่อกราฟกว้างพอ จอเล็กข้ามปีเองแต่ยังถี่ (BUGS ข้อ 946 พี่กัน "ให้ขึ้นทุกปี ถ้าจอใหญ่ เเต่จอเล็กลงมาก้เเสดงน้อยลงเเต่ก้ยัีงละเอียด")
                ticks: {
                  ...ax.x.ticks,
                  stepSize: 1,
                  maxTicksLimit: 100,
                  autoSkip: true,
                  autoSkipPadding: 10,
                  callback: (v) => String(v),
                },
              },
            },
          },
        };
      },
    },
  ];
}
