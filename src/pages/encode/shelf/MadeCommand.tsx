/* คำสั่งเต็มที่รันจริงตอนแปลงไฟล์นี้ (BUGS ข้อ 1105) · ยาวเลื่อนในกรอบตัวเอง กรอบสูงเท่าเดิมเสมอ */
import { useRef, useState } from "react";
import { copyText } from "../../../components/CtxMenu";
import { IbTick, IcCopy, IcKeyboard } from "../../../components/icons";
import { useToast } from "../../../components/Toasts";
import { Keep, Skel } from "../../../components/ui";
import Sec from "../Sec";

const COPIED_MS = 1500;

export default function MadeCommand({ commands }: { commands: string[] | null }) {
  const toast = useToast(),
    [copied, setCopied] = useState(false),
    timer = useRef(0),
    empty = commands?.length ? undefined : commands ? "รายการนี้ไม่ได้จดคำสั่งไว้" : "กำลังอ่านคำสั่ง";
  const copy = async () => {
    if (empty || !commands) return;
    try {
      await copyText(commands.join("\n"));
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch (e) {
      toast({ kind: "bad", title: "คัดลอกคำสั่งไม่ได้", detail: String(e) });
    }
  };
  return (
    <Sec
      icon={<IcKeyboard size={15} />}
      title="คำสั่งเต็ม"
      right={
        <button
          type="button"
          className={"enc-link" + (empty ? " off" : "")}
          aria-disabled={!!empty || undefined}
          title={empty ?? "คัดลอกคำสั่งทั้งหมด"}
          onClick={() => void copy()}
          data-es-copy
        >
          <Keep all={["คัดลอก", "คัดลอกแล้ว"]} icon={copied ? <IbTick size={13} /> : <IcCopy size={13} />}>
            {copied ? "คัดลอกแล้ว" : "คัดลอก"}
          </Keep>
        </button>
      }
    >
      <div className="es-cmd" data-es-cmd tabIndex={0} aria-label="คำสั่งเต็ม">
        {commands ? (
          commands.length ? (
            commands.map((c, i) => <p key={i}>{c}</p>)
          ) : (
            <p>{empty}</p>
          )
        ) : (
          [92, 78, 85].map((w) => <Skel key={w} w={`${w}%`} h={11} />)
        )}
      </div>
    </Sec>
  );
}
