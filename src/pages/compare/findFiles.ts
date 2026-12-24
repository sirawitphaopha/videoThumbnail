/* ของที่โปรแกรมรู้อยู่แล้วเกี่ยวกับไฟล์ที่จะเทียบ ไฟล์ที่แปลงจากเรื่องนี้ กับเฟรมที่กดหัวใจ (แผน encode ชั้น 4.1) */
import { vencShelfApi, vidApi, type EncodedItem, type Movie } from "../../lib/api";
import { fileSec } from "../../lib/watchJob";

async function madeIn(adult: boolean): Promise<EncodedItem[]> {
  try {
    return (await vencShelfApi.list(adult)).items;
  } catch {
    // อ่านชั้นไฟล์ที่แปลงไม่ได้ ยังเทียบต่อได้ แค่ต้องเพิ่มไฟล์เอง
    return [];
  }
}

/** เปิดมาไฟล์เดียว ไฟล์ที่แปลงจากเรื่องนี้ขึ้นให้เอง ต้นฉบับอยู่หน้าสุด (รายงานข้อ 14.10.3)
    ฉากที่ตัดออกมาไม่ขึ้นให้ มีแค่ช่วงเดียว เฟรมส่วนใหญ่ของเรื่องไม่อยู่ในไฟล์ */
export async function withMade(paths: string[]): Promise<string[]> {
  const [one] = paths;
  if (!one || paths.length > 1) return paths;
  const made = (await Promise.all([madeIn(false), madeIn(true)]))
      .flat()
      .filter((x) => x.here && !x.cut && (x.src === one || (x.path === one && x.srcHere))),
    [first] = made;
  return first ? [...new Set([first.src, ...made.map((x) => x.path)])] : paths;
}

/** เวลาในไฟล์ของเฟรมที่กดหัวใจ · หัวใจจำเวลานับจากเฟรมแรก แปลงด้วยตารางเฟรมที่อ่านไว้ตอนกด */
export async function likesOf(movie: Movie | undefined): Promise<number[]> {
  if (!movie?.likes?.length) return [];
  const table = await vidApi.table(movie.path).catch(() => null);
  return movie.likes.map((l) => fileSec(table, l.ms)).sort((a, b) => a - b);
}
