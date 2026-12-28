/* ของระดับไฟล์ของกรอบภาพหนัง ข้อความที่ตาเห็นบนภาพ ขนาดกรอบ ความกว้างแถบ คำอธิบาย ⓘ เครื่องมือบนภาพ และชนิดของ props
   แยกจาก SubVideo.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 10) เนื้อโค้ดยกมาทั้งก้อน */
import { type SubDoc, type SubEvent } from "../../lib/api";
import { type Tip } from "../../lib/codecAdv";
import { isAss } from "../../lib/subText";
import { type AudSrc } from "../../lib/audioPlay";
import { tip } from "../../lib/tips";

/** ข้อความที่ตาเห็นบนภาพ ไม่มีแท็ก ขึ้นบรรทัดจริง */
export function shownText(e: SubEvent, d: SubDoc) {
  return isAss(d)
    ? e.text
        .replace(/\{[^}]*\}/g, "")
        .replace(/\\[Nn]/g, "\n")
        .replace(/\\h/g, " ")
    : e.text.replace(/<[^>]*>/g, "");
}

export const FIT_W = 288,
  FIT_H = 162;
/** แถบเลือกเครื่องมือซ้ายของภาพ กว้างรวมช่องห่าง */
export const TOOLBAR_W = 34;
/** แถบใต้ภาพกว้างอย่างน้อยเท่านี้ ปุ่มห้าปุ่ม ช่องเวลากับเลขเฟรม AUTO และเมนูวางได้ในแถวเดียว (BUGS ข้อ 113)
    ภาพพอดีกรอบแคบกว่า กรอบกว้างขึ้นมีแถบดำข้างภาพ ขนาดภาพเท่าเดิม */
export const BAR_MIN = 392;
/** แผงซูมแนวนอน แนวตั้ง ความดังข้างคลื่นเสียงรวมช่องห่าง (SubAudio.tsx) วัดจากหน้าจริง 1280 × 800 */
export const AUD_SIDE = 78;
export const VISUAL_TIP: Tip = tip("vidShared.VISUAL_TIP");

export type Props = {
  doc: SubDoc;
  ev: SubEvent | null;
  delayMs: number;
  /** ชื่อไฟล์หนังที่แสดงในรายละเอียด */
  name: string;
  onAddMovie?: () => void;
  onDummy: () => void;
  onDetails: () => void;
  onJump: () => void;
  /** ปิดวิดีโอจำลองหรือวิดีโอ (หน้าแก้ซับล้างค่าที่ไฟล์ ASS จำไว้ด้วย) */
  onClose: () => void;
  /** Ctrl กับลูกศร ไปขอบบรรทัด ต้องเลือกบรรทัดถัดไปได้ หน้าแก้ซับจึงเป็นคนทำ */
  onKey: (e: React.KeyboardEvent) => void;
  /** แทร็กเสียงที่หน้าแก้ซับใช้ (คลื่นเสียง) เล่นคู่กับภาพตอนกดเล่น · ไม่มี = เล่นภาพอย่างเดียว */
  audio: AudSrc | null;
};
