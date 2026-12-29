/* ขนาดของชั้นแต่ละหน้าตา หน่วยเซนติเมตร · แยกจาก dvdShelf.ts ให้ตัวคิดขนาดรูปใช้ได้โดยไม่ต้องโหลดตัววาดสามมิติ (BUGS ข้อ 1399) */
import { SHELF } from "./dvdModel";

export type ShelfLook = "wood" | "plain" | "steel";
/** แผ่นชั้นหนาเท่านี้ */
const BOARD = 2.8;
/** เสาข้างของแต่ละแบบหนาเท่านี้ */
export const POST: Record<ShelfLook, number> = { wood: 2, plain: 1.2, steel: 2.4 };
/** เผื่อขอบซ้ายขวา เสาอยู่หน้ากว่าสัน บนจอจึงกว้างกว่าขนาดจริงนิดหนึ่ง */
const EDGE = 0.7;

/** ความสูงของชั้นทั้งหมดเป็นเซนติเมตร รวมแผ่นบนกับแผ่นล่าง */
export const shelfHeight = (rows: number) => rows * SHELF.row + BOARD;
/** ความยาวที่วางกล่องได้ของชั้นที่กว้างเท่านี้ หักเสาสองข้าง */
export const roomOf = (wide: number, look: ShelfLook) => Math.max(1, wide - 2 * (POST[look] + EDGE));

/** ของทุกชิ้นอยู่ห่างแผ่นชั้นไม่เกินนี้ กล่องที่ดึงออกมายื่นไกลสุดราว 25 */
const DEEP = 60;
/** ช่วงลึกที่กล้องต้องวาด ใกล้สุดกับไกลสุด เมื่อกล้องห่างจากชั้นเท่านี้ */
export const depthRange = (z: number): [number, number] => [Math.max(1, z - DEEP), z + DEEP];
