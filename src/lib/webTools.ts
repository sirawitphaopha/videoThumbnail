/* ทางคุยระหว่างแถวเครื่องมือในหน้าต่างเว็บ (src/browser/WebTools.tsx) กับหน้าต่างเปิดเว็บหาข้อมูลในหน้าต่างโปรแกรม (src/pages/shelf/JavWebDialog.tsx)
   ปุ่มอ่านทั้งหน้ากับลากกรอบย้ายไปอยู่ในหน้าต่างเว็บ ไม่ต้องสลับกลับมาหน้าต่างโปรแกรม (BUGS ข้อ 584.12 พี่กัน "ปุ่มเครื่องมือมันควรอยุ่ในเว็บ")
   หน้าต่างโปรแกรมยังเป็นตัวทำงานจริง แถวเครื่องมือแค่ส่งคำสั่งกับแสดงสถานะ งานบันทึกจึงอยู่ที่เดียวเหมือนเดิม */

export const EV_TOOLS_STATE = "jav-web-tools";
export const EV_TOOLS_DO = "jav-web-do";
export const EV_TOOLS_HELLO = "jav-web-hello";
/** หน้าต่างเว็บถูกปิด (กดปิดหน้าต่างหรือDestroy) หน้าต่างโปรแกรมต้องปิดสถานะเปิดแล้ว */
export const EV_WEB_CLOSED = "jav-web-closed";

export type WebPick = { text: string; links: string[]; imageUrl: string };
export type PickKind = "title" | "actresses" | "studio" | "cover";

/** สถานะที่แถวเครื่องมือแสดง · null = ไม่ได้เปิดมาจากเรื่องไหน */
export type WebToolsState = {
  code: string;
  busy: boolean;
  sniping: boolean;
  msg: { kind: "ok" | "warn" | "info"; text: string } | null;
  pick: WebPick | null;
} | null;

export type WebToolsDo =
  | { action: "grab" }
  | { action: "region" }
  | { action: "apply"; kind: PickKind }
  | { action: "dropPick" };
