/* หน้าตรวจไฟล์มีสองแท็บ ตรวจว่าไฟล์เสีย กับหาหนังซ้ำจากหน้าตาภาพ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186)
   แท็บตรวจไฟล์ซ่อนไว้ไม่ถอด เรื่องที่ติ๊กกับที่เลื่อนไว้อยู่ครบตอนสลับกลับ · แท็บหนังซ้ำสร้างเมื่อเปิดครั้งแรก */
import { useState, type ComponentProps } from "react";
import { IcCheck } from "../../components/icons";
import { IcTwins } from "../../components/icons/twin";
import CheckPage from "./CheckPage";
import DupPane from "./dup/DupPane";

const TABS = [
  { id: "files", icon: <IcCheck size={15} />, text: "ตรวจว่าไฟล์เสีย" },
  { id: "dup", icon: <IcTwins />, text: "หาหนังซ้ำ" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function CheckTabs(p: ComponentProps<typeof CheckPage>) {
  const [picked, setPicked] = useState<Tab>("files"),
    [opened, setOpened] = useState(false);
  // หน้าอื่นส่งเรื่องมาตรวจ ต้องเห็นแท็บตรวจไฟล์
  if (p.req && picked !== "files") setPicked("files");
  const pick = (id: Tab) => {
    setPicked(id);
    if (id === "dup") setOpened(true);
  };
  return (
    <div className="ckpage">
      <div className="cktabs">
        <div className="seg" role="group" aria-label="งานของหน้าตรวจไฟล์">
          {TABS.map(({ id, icon, text }) => (
            <button
              key={id}
              type="button"
              className={picked === id ? "on" : ""}
              aria-pressed={picked === id}
              onClick={() => pick(id)}
              data-dup-tab={id}
            >
              <span className="dup-mark">
                {icon}
                {text}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="ckslot" hidden={picked !== "files"}>
        <CheckPage {...p} />
      </div>
      {opened && (
        <div className="ckslot" hidden={picked !== "dup"}>
          <div className="pagewrap" data-check>
            <DupPane />
          </div>
        </div>
      )}
    </div>
  );
}
