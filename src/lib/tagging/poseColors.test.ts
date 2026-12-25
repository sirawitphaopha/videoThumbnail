import { expect, test } from "vitest";
import { POSES } from "../scene/adultTags";
import { poseColor } from "./poseColors";

/** ความสว่างสัมพัทธ์แบบ WCAG ของ oklch */
function light(css: string): number {
  const [L, C, h] = /oklch\((.+)\)/.exec(css)![1]!.split(" ").map(Number) as [number, number, number],
    a = C * Math.cos((h * Math.PI) / 180),
    b = C * Math.sin((h * Math.PI) / 180),
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3,
    clip = (v: number) => Math.min(1, Math.max(0, v));
  return (
    0.2126 * clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

test("ท่าหลักได้สีไม่ซ้ำกันครบทุกท่า แบบย่อยใช้สีของท่าหลัก", () => {
  expect(new Set(POSES.map((p) => poseColor(p.name))).size).toBe(POSES.length);
  expect(poseColor("Cowgirl/Leaning Cowgirl/Anal")).toBe(poseColor("Cowgirl"));
});

test("ตัวหนังสือขาวบนสีของทุกท่าอ่านออก ต่างกันอย่างน้อย 4.5 เท่า", () => {
  const low = POSES.map((p) => [p.name, 1.05 / (light(poseColor(p.name)) + 0.05)] as const).filter(([, v]) => v < 4.5);
  expect(low).toEqual([]);
});

test("ท่าที่เพิ่มเองได้สีเดิมทุกครั้ง", () => {
  expect(poseColor("ท่าของพี่กัน")).toBe(poseColor("ท่าของพี่กัน/Anal"));
});
