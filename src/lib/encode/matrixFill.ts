/* ตาราง quant สำเร็จรูปของ H.264 ไว้เติมในหน้าต่างแก้ตาราง (BUGS ข้อ 1075) · เรียงซ้ายไปขวา บนลงล่าง ตรงกับที่ x264 รับ
   jvt คือตารางในมาตรฐาน intra กับ inter คนละตาราง ลองแล้วได้ภาพตรงกับ cqm=jvt ทุกจุด */
const nums = (text: string) => text.trim().split(/\s+/).map(Number);

const INTRA_4 = nums("6 13 20 28  13 20 28 32  20 28 32 37  28 32 37 42"),
  INTER_4 = nums("10 14 20 24  14 20 24 27  20 24 27 30  24 27 30 34"),
  INTRA_8 = nums(`
    6 10 13 16 18 23 25 27   10 11 16 18 23 25 27 29   13 16 18 23 25 27 29 31   16 18 23 25 27 29 31 33
    18 23 25 27 29 31 33 36   23 25 27 29 31 33 36 38   25 27 29 31 33 36 38 40   27 29 31 33 36 38 40 42`),
  INTER_8 = nums(`
    9 13 15 17 19 21 22 24   13 13 17 19 21 22 24 25   15 17 19 21 22 24 25 27   17 19 21 22 24 25 27 28
    19 21 22 24 25 27 28 30   21 22 24 25 27 28 30 32   22 24 25 27 28 30 32 33   24 25 27 28 30 32 33 35`);

export type MatrixFill = "flat" | "intra" | "inter";
export const matrixFill = (kind: MatrixFill, size: number): number[] =>
  kind === "flat"
    ? Array<number>(size).fill(16)
    : { intra: size === 16 ? INTRA_4 : INTRA_8, inter: size === 16 ? INTER_4 : INTER_8 }[kind];

/** ชื่อค่าของ x264 บอกว่าเป็นตารางของบล็อกแบบไหน cqm4i ของ intra · cqm4p ของ inter · cqm4 ใช้ทั้งสองแบบ */
export function matrixFills(name: string): MatrixFill[] {
  const of = /^cqm\d([ip])/.exec(name)?.[1];
  return of === "i" ? ["flat", "intra"] : of === "p" ? ["flat", "inter"] : ["flat", "intra", "inter"];
}
