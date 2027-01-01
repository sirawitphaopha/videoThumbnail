/* ไฟล์ตั้งค่าเสียหรือหายตอนเปิดโปรแกรม แถบแจ้งบอกว่าอะไรกลับมาและอะไรต้องทำเอง (BUGS ข้อ 1526) */
import type { Settings, SettingsReply } from "./api";

export interface LoadedSay {
  kind: "warn" | "bad";
  title: string;
  detail: string;
}

const SAFE = "ไฟล์หนังในเครื่องไม่ได้รับผลกระทบ";

/** รายชื่อโฟลเดอร์หนังที่คืนจากคลังหนัง · ว่างคือไม่มีอะไรต้องคืน */
function foldersSay({ folders, adult }: SettingsReply["recovered"]): string {
  if (!folders) return "";
  const back = `เอารายชื่อโฟลเดอร์หนัง ${folders} โฟลเดอร์คืนจากชั้นวางแล้ว`;
  // คลังจากรุ่นก่อนไม่ได้จดว่าโฟลเดอร์ไหนเป็นของคลังไหน
  if (adult === null) return `${back}  โฟลเดอร์ของคลังหนังผู้ใหญ่จะขึ้นชั้นวางปกติด้วย ถ้ามีให้ย้ายกลับที่หน้าตั้งค่า`;
  return adult ? `${back} เป็นของคลังหนังผู้ใหญ่ ${adult} โฟลเดอร์` : back;
}

/** null คือไฟล์ตั้งค่าปกติ ไม่ต้องบอกอะไร */
export function loadedSay({ loadedFrom, recovered, resetFields }: Omit<SettingsReply, "settings">): LoadedSay | null {
  const folders = foldersSay(recovered);
  const join = (...parts: string[]) => parts.filter(Boolean).join("  ");
  switch (loadedFrom) {
    case "partial": {
      // ช่องเดียวผิดชนิด ไม่ทิ้งทั้งไฟล์ (AUDIT ข้อ 129)
      const lost = resetFields.some((f) => f === "folders" || f === "adultFolders");
      const shelf = lost ? folders || "รายชื่อโฟลเดอร์หนังอยู่ในช่องที่เสีย ให้เพิ่มโฟลเดอร์ใหม่ที่หน้าตั้งค่า" : "รายชื่อโฟลเดอร์หนังยังอยู่ครบ";
      return {
        kind: "warn",
        title: "ไฟล์ตั้งค่าเสียบางช่อง จึงกลับเป็นค่าตั้งต้นเฉพาะช่องนั้น",
        detail: join(`เสีย ${resetFields.length} ช่อง ค่าอื่นยังอยู่ครบ`, shelf, SAFE),
      };
    }
    case "backup":
      return {
        kind: "warn",
        title: "อ่านไฟล์ตั้งค่าไม่ได้ ใช้ชุดที่สำรองไว้แทน",
        detail: `การตั้งค่าย้อนกลับไปเป็นครั้งก่อนหน้าหนึ่งครั้ง ส่วนหนังบนชั้นวางกับ${SAFE}`,
      };
    case "defaults":
      return {
        kind: "bad",
        title: "ไฟล์ตั้งค่าเสียทั้งสองชุด กลับไปใช้ค่าเริ่มต้น",
        detail: join(folders, `ค่าอื่นตั้งใหม่ได้ที่หน้าตั้งค่า และ${SAFE}`),
      };
    case "new":
      // เปิดครั้งแรกจริงไม่มีหนังในคลังให้คืน
      if (!folders) return null;
      return {
        kind: "bad",
        title: "ไฟล์ตั้งค่าหายไป กลับไปใช้ค่าเริ่มต้น",
        detail: join(folders, `ค่าอื่นตั้งใหม่ได้ที่หน้าตั้งค่า และ${SAFE}`),
      };
    case "file":
      return null;
  }
}

/** เปิดโปรแกรมแล้วต้องอ่านโฟลเดอร์หนังใหม่ไหม · มีแต่โฟลเดอร์คลังผู้ใหญ่ก็ต้องอ่าน (BUGS ข้อ 1526) */
export const readsOnStart = (s: Pick<Settings, "folders" | "adultFolders" | "rescanOnStart">) =>
  s.rescanOnStart && s.folders.length + (s.adultFolders?.length ?? 0) > 0;
