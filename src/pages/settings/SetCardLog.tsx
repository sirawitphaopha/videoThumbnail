/* การ์ดบันทึกการใช้งาน · แยกจาก SetCardsShelf.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { IcFolder } from "../../components/icons";
import { Phr, Skel } from "../../components/ui";
import { logApi } from "../../lib/api";
import LogViewer from "./LogViewer";
import SecCard from "./SecCard";
import type { SetOpen } from "./setCtx";

/** บันทึกการใช้งาน (พี่กันเสนอ 12 พ.ย. 2569 "ทำ log ของโปรแกรม ว่าเราทำอะไรในโปรแกรมมั่ง เอาไว้ตรวจทาน") · ไฟล์อยู่ในเครื่อง ไม่ส่งออกเน็ต */
export default function SetCardLog({ pg }: { pg: SetOpen }) {
  const { logInfo, sec, toast } = pg;
  return (
    <SecCard id="log" sec={sec} style={{ paddingBottom: 0 }}>
      {/* จำนวนที่จดวันนี้อยู่ข้างชื่อหัวข้อ ไม่เป็นแถวของตัวเอง (BUGS ข้อ 335 พี่กันสั่ง "ย้ายอันนี้ไปไว้จุดอื่นกหน่อย มันจะได้ไม่กินที่") */}
      <h3 style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          บันทึกการใช้งาน
          <span className="small" style={{ fontWeight: 400, whiteSpace: "nowrap" }} data-actlog-count>
            {logInfo == null ? (
              <Skel w={90} h={14} r={7} />
            ) : logInfo === "bad" ? (
              <span className="toolbad">อ่านบันทึกไม่ได้</span>
            ) : (
              <span data-actlog-lines>วันนี้จดไว้ {logInfo.monthLines.toLocaleString("en-US")} รายการ</span>
            )}
          </span>
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() =>
            logApi.openDir().catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์บันทึกไม่ได้", detail: String(e) }))
          }
          data-actlog-open
        >
          <IcFolder size={15} />
          เปิดโฟลเดอร์บันทึก
        </button>
      </h3>
      {/* คำอธิบายสองอันรวมเป็นอันเดียวใต้หัวข้อ (BUGS ข้อ 321 พี่กันสั่ง "เอาคำอธิบายสองอันนี้รวมกัน") · เดิมแยกเป็นคำอธิบายหัวข้อกับคำอธิบายของแถว วันนี้จดไว้ */}
      <div className="small" style={{ marginBottom: 6 }} data-actlog-what>
        <Phr>
          {
            "โปรแกรมจดทุกอย่างที่ทำในเครื่องนี้ไว้ใช้ย้อนดูว่ากดอะไรไปก่อนเจอปัญหา  แต่ละรายการมีวันเวลา ชนิด ชื่องาน และรายละเอียด ทั้งงานที่เขียน ย้าย หรือลบไฟล์ซึ่งจดค่าที่ส่งไปเต็ม คำสั่งอื่น การกดปุ่ม การเปลี่ยนหน้า และข้อผิดพลาดพร้อมข้อความ  สิ่งที่พิมพ์ในช่องกรอกไม่จด  บันทึกแยกวันละไฟล์ เปิดด้วย Notepad ได้ ไม่ถูกส่งออกไปที่ไหน และเก็บไว้ 12 เดือนล่าสุด"
          }
        </Phr>
      </div>
      {/* คำอธิบายเป็นตัวเล็กใต้หัวข้อแบบแถวอื่นในหน้าตั้งค่า ไม่ซ่อนใน ⓘ (BUGS ข้อ 95 พี่กันทัก 13 พ.ย. 2569 "ปกติ หน้าตั้งค่า พวกคำอธิบาย มันอยู่ใต้หัวข้อนี่นา") */}
      {/* กดที่อยู่แล้วเปิดโฟลเดอร์ใน Explorer (BUGS ข้อ 96 พี่กันทัก 13 พ.ย. 2569 "กดไปไม่ได้อ่ะ" · เดิมเป็นตัวหนังสือธรรมดา ต้องไปกดปุ่มที่หัวการ์ด) */}
      {/* ที่เก็บกับที่อยู่อยู่แถวเดียวกัน ที่อยู่เป็นการ์ดมีไอคอนโฟลเดอร์ (BUGS ข้อ 337 พี่กันสั่ง "ที่เก็บ เเล้วต่อด้วย path เเละใส่เป็นการ์ด ... คือทำให้มันเหลือ 1 เเถว") */}
      {/* ระยะบนกับล่างเท่ากัน 10 จุด เส้นคั่นถึงการ์ด (ขอบ 1 + 9) กับการ์ดถึงแถบเครื่องมือ (BUGS ข้อ 339 "ระยะห่างบนล่างต้องเท่ากัน" เดิม 14 กับ 8) */}
      <div
        className="setrow"
        style={{ paddingTop: 9, paddingBottom: 10, justifyContent: "flex-start", gap: 12 }}
        data-actlog-where
      >
        <div className="lbl" style={{ flex: "none" }}>
          ที่เก็บ
        </div>
        {logInfo && logInfo !== "bad" ? (
          <button
            type="button"
            className="pathcard"
            title="กดเพื่อเปิดโฟลเดอร์นี้"
            onClick={() =>
              logApi.openDir().catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์บันทึกไม่ได้", detail: String(e) }))
            }
            data-actlog-dir
          >
            <IcFolder size={14} />
            {logInfo.dir}
          </button>
        ) : (
          <span className="small" data-actlog-dir>
            —
          </span>
        )}
      </div>
      {/* ดูบันทึกในโปรแกรม แบ่งตามวัน (BUGS ข้อ 241.7) */}
      {sec === "log" && <LogViewer toast={toast} />}
    </SecCard>
  );
}
