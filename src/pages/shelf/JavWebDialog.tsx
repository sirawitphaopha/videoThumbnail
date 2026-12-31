/* หน้าต่างช่วยเปิดเว็บ JavBus / JavLibrary / JavDB ผ่าน WebView2 (บล็อกป๊อปอัป/โฆษณา + จำคุกกี้)
   รองรับทั้งอ่านทั้งหน้า และลากกรอบเลือกเฉพาะส่วนบนหน้าเว็บ (เหมือนแคปภาพ)
   เรียงเป็นสามขั้น ปุ่มของขั้นที่ยังไปไม่ถึงจางพร้อมเหตุผล (BUGS ข้อ 584.11) */
import Dialog from "../../components/Dialog";
import { IbCrop, IbTick, IcClose } from "../../components/icons";
import JavWebPreview from "./JavWebPreview";
import JavWebSteps from "./JavWebSteps";
import { useJavWeb, type JavWebProps } from "./useJavWeb";

export default function JavWebDialog(p: JavWebProps) {
  const w = useJavWeb(p);
  const { busy, opened, sniping, setSniping, startRegion, grab, close } = w;
  const notYet = !opened ? "เปิดหน้าต่างเว็บในขั้นที่ 2 ก่อน" : undefined;
  const wait = busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined;

  return (
    <>
      <Dialog
        open={p.open}
        onClose={close}
        kind="work"
        width={640}
        title="เปิดเว็บหาข้อมูล"
        said={w.said}
        actions={
          <>
            <button
              type="button"
              className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
              style={{ marginRight: "auto" }}
              aria-disabled={busy || undefined}
              title={wait}
              onClick={() => {
                if (!busy) close();
              }}
              data-jav-web-close
            >
              <IcClose size={13} />
              ปิด
            </button>
            {/* ปุ่มของขั้นที่ 3 จางจนกว่าจะเปิดหน้าต่างเว็บ ชี้แล้วบอกเหตุผล (BUGS ข้อ 584.11) */}
            <button
              type="button"
              className={"btn " + (busy || notYet ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || !!notYet || undefined}
              title={wait ?? notYet ?? (sniping ? "กดอีกครั้งเพื่อเลิกรอ" : "ลากคลุมเฉพาะส่วนบนหน้าเว็บ เช่นชื่อนักแสดง")}
              onClick={() => {
                if (sniping) {
                  setSniping(false);
                  return;
                }
                if (!busy && !notYet) void startRegion();
              }}
              data-jav-region
            >
              <IbCrop size={14} />
              {sniping ? "กำลังรอลากกรอบ กดเพื่อเลิกรอ" : "ลากกรอบเลือกส่วน"}
            </button>
            <button
              type="button"
              className={"btn " + (busy || notYet ? "btn-wait" : "btn-main")}
              aria-disabled={busy || !!notYet || undefined}
              title={wait ?? notYet ?? "อ่านหน้าเว็บที่เปิดอยู่ แล้วให้เลือกช่องก่อนบันทึก"}
              onClick={() => {
                if (!busy && !notYet) void grab();
              }}
              data-jav-web-grab
            >
              <IbTick size={14} />
              อ่านทั้งหน้า
            </button>
          </>
        }
      >
        <JavWebSteps w={w} />
      </Dialog>
      <JavWebPreview w={w} />
    </>
  );
}
