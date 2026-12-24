/* รูปโค้งของเสียงที่ค่อย ๆ เบาแล้วดังตรงรอยต่อ (BUGS ข้อ 1112 · รายงานข้อ 14.16.4) · ชื่อกับสูตรตาม af_afade.c ของ ffmpeg
   วาดเส้นจากสูตรเดียวกับที่ใช้ทำเสียงจริง รูปที่เห็นจึงเป็นรูปที่ได้ */
export type Curve = { id: string; name: string; gain: (x: number) => number };

/** x เวลาในช่วงที่ดังขึ้น 0 ถึง 1 · คืนความดัง 0 ถึง 1 */
export const CURVES: Curve[] = [
  { id: "tri", name: "Linear", gain: (x) => x },
  { id: "qsin", name: "Quarter sine", gain: (x) => Math.sin((x * Math.PI) / 2) },
  { id: "hsin", name: "Half sine", gain: (x) => (1 - Math.cos(x * Math.PI)) / 2 },
  { id: "esin", name: "Exponential sine", gain: (x) => 1 - Math.cos((Math.PI / 4) * ((2 * x - 1) ** 3 + 1)) },
  { id: "log", name: "Logarithmic", gain: (x) => (x > 0 ? Math.max(0, 1 + 0.2 * Math.log10(x)) : 0) },
  { id: "par", name: "Parabola", gain: (x) => 1 - Math.sqrt(1 - x) },
  { id: "cub", name: "Cubic", gain: (x) => x ** 3 },
  { id: "squ", name: "Square root", gain: (x) => Math.sqrt(x) },
  { id: "cbr", name: "Cubic root", gain: (x) => Math.cbrt(x) },
  { id: "exp", name: "Exponential", gain: (x) => Math.exp(-11.512925464970227 * (1 - x)) },
];
export const FIRST_CURVE = "tri";

const STEPS = 12;
/** เส้นความดังในกรอบกว้าง w สูง h · down คือช่วงที่เบาลง */
export function curvePath({ gain }: Curve, w: number, h: number, down = false): string {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const x = i / STEPS,
      y = h * (1 - gain(down ? 1 - x : x));
    return `${i ? "L" : "M"}${(x * w).toFixed(1)} ${y.toFixed(1)}`;
  }).join("");
}
