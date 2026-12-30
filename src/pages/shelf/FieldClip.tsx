/* ปุ่มคัดลอกกับวางแบบไอคอนท้ายช่องกรอก (BUGS ข้อ 1437.2) ทำสำเร็จไอคอนเป็นถูก ทำไม่ได้เป็นกากบาท แล้วกลับเอง
   คลิปบอร์ดอ่านผ่านฝั่ง Rust ไม่เด้งหน้าต่างขออนุญาต */
import { useEffect, useState } from "react";
import { copyText } from "../../components/CtxMenu";
import { IbTick, IcClose, IcCopy, IcPaste } from "../../components/icons";
import { infoApi } from "../../lib/api";

type Act = "copy" | "paste";

export default function FieldClip(p: { what: string; value: string; onPaste: (v: string) => void }) {
  const [done, setDone] = useState<{ act: Act; ok: boolean } | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 1400);
    return () => clearTimeout(t);
  }, [done]);

  const run = async (act: Act) => {
    try {
      if (act === "copy") await copyText(p.value.trim());
      else {
        // คัดลอกจากหน้าเว็บมักติดบรรทัดใหม่มาด้วย ชื่ออยู่บรรทัดแรก
        const text = (await infoApi.clipboardText()).trim().split(/\r?\n/)[0]?.trim() ?? "";
        if (!text) throw new Error("ว่าง");
        p.onPaste(text);
      }
      setDone({ act, ok: true });
    } catch {
      setDone({ act, ok: false });
    }
  };
  const button = (act: Act, Icon: typeof IcCopy, say: string, fail: string, off: string) => {
    const now = done?.act === act ? done : null,
      title = off || (now && !now.ok ? fail : say);
    return (
      <button
        type="button"
        className={"fclip" + (now ? (now.ok ? " ok" : " bad") : "")}
        aria-label={title}
        title={title}
        aria-disabled={!!off || undefined}
        onClick={() => !off && void run(act)}
        data-field-clip={act}
      >
        {!now ? <Icon size={15} /> : now.ok ? <IbTick size={15} /> : <IcClose size={15} />}
      </button>
    );
  };
  return (
    <>
      {button("copy", IcCopy, `คัดลอก${p.what}`, "คัดลอกไม่ได้", p.value.trim() ? "" : "ช่องว่างอยู่ ไม่มีอะไรให้คัดลอก")}
      {button("paste", IcPaste, `วาง${p.what}แทนที่ในช่อง`, "คลิปบอร์ดไม่มีข้อความ", "")}
    </>
  );
}
