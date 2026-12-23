/* สัดส่วนช่องปก กว้างหารสูง ของคลังหนังผู้ใหญ่ (BUGS ข้อ 694.4) · ชั้นวางปกติใช้ 2 : 3
   0.705 เท่าปกหน้าของกล่องดีวีดีจริง ปกจึงเห็นเต็มใบ ไม่ถูกบีบและไม่โดนตัดขอบ
   ฝั่ง Rust ใช้เลขเดียวกันตอนครอปให้เอง (javmeta/autocrop.rs FRONT_ASPECT) */
export const ADULT_COVER = 0.705;
/** ปกกางทั้งใบ หลัง สัน หน้า 800 × 538 จุด ไม่ตัดลง 16 : 9 (BUGS ข้อ 694.7) */
export const ADULT_WIDE = 800 / 538;

/** ช่องปกบนชั้นหนังผู้ใหญ่ ทุกใบเท่ากัน */
export const javSlot = (orient: "tall" | "wide") => (orient === "wide" ? ADULT_WIDE : ADULT_COVER);

/** รูปต่างจากช่องเกินราว 1.5% ย่อให้เห็นเต็มใบในช่อง · ต่างน้อยกว่านั้นให้เต็มช่อง ล้นไม่ถึง 2 จุดบนจอ */
export const fitInSlot = (a: number | null | undefined, slot: number) => !!a && Math.abs(a / slot - 1) > 0.015;

/** สัดส่วนปกตั้งในแผงขวากับตาราง ที่นั่นไม่ต้องเรียงคอลัมน์ คลังผู้ใหญ่จึงใช้สัดส่วนรูปจริง */
export const artRatio = (a: number | null | undefined, adult?: boolean) =>
  !adult ? 2 / 3 : fitInSlot(a, ADULT_COVER) ? Math.min(1, Math.max(0.5, a!)) : ADULT_COVER;

/** ช่องปกของชั้นไฟล์ที่แปลง แยกตามคลัง ทุกใบเท่ากัน คอลัมน์จึงตรงทุกแถว (BUGS ข้อ 1105) */
export const encodedSlot = (adult: boolean, orient: "tall" | "wide") =>
  adult ? javSlot(orient) : orient === "wide" ? 16 / 9 : artRatio(null);
