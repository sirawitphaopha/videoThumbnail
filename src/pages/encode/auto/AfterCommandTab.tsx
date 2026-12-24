/* คำสั่งของผู้ใช้เมื่อแปลงเสร็จ (แผน encode ชั้น 5.4)
   🔴 เปิดหรือเปลี่ยนคำสั่งที่เปิดอยู่ ต้องกดยืนยันในหน้าต่างที่แสดงคำสั่งเต็มทุกครั้ง Rust เทียบข้อความเดียวกันอีกชั้น */
import { useEffect, useRef, useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IbPlay, IbTick, IcFile, IcPlus } from "../../../components/icons";
import { IcFlag, IcMinus, IcTerminal, IcWarn } from "../../../components/icons/encode";
import ThaiInput from "../../../components/ThaiInput";
import { Phr, Seg, Skel } from "../../../components/ui";
import { autoApi, type AfterCommand, type CommandShown } from "../../../lib/api/auto";
import { marked, titled } from "../marks";
import { pickAnyExe } from "../pick";
import type { AutoTools } from "./useAuto";

const WHAT: Record<string, string> = {
  file: "ไฟล์ใหม่",
  source: "ต้นฉบับ",
  folder: "โฟลเดอร์ของไฟล์ใหม่",
  title: "ชื่อเรื่อง",
  done: "จำนวนที่เสร็จ",
  failed: "จำนวนที่ไม่สำเร็จ",
};

export default function AfterCommandTab({ tools, saved }: { tools: AutoTools; saved: AfterCommand }) {
  const [draft, setDraft] = useState(saved),
    [shown, setShown] = useState<CommandShown | null>(null),
    [asking, setAsking] = useState(false),
    asked = useRef(false);
  const edit = (patch: Partial<AfterCommand>) => setDraft((d) => ({ ...d, ...patch }));
  // ถามคำสั่งเต็มจาก Rust ที่เดียว หน้าจอไม่ต่อข้อความเอง ที่เห็นจึงเป็นที่รันจริง
  useEffect(() => {
    let live = true;
    // เพิ่งเปิดถามทันที พิมพ์อยู่รอให้หยุดก่อน
    const wait = asked.current ? 150 : 0;
    asked.current = true;
    const t = window.setTimeout(() => {
      autoApi.shown(draft).then(
        (s) => live && setShown(s ?? null),
        () => live && setShown(null),
      );
    }, wait);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [draft]);
  const same = JSON.stringify({ ...draft, on: true }) === JSON.stringify({ ...saved, on: true }),
    why = !shown ? "กำลังตรวจคำสั่ง" : shown.problem;
  const confirm = async () => {
    if (shown && (await tools.saveCommand({ ...draft, on: true }, shown.line))) {
      edit({ on: true });
      setAsking(false);
    }
  };
  return (
    <>
      <p className="small">
        <Phr>เรียกโปรแกรมของคุณเองหลังแปลงเสร็จ เช่น คัดลอกไปเครื่องอื่น ปิดไว้เป็นค่าตั้งต้น และไม่ติดไปกับชุดที่ส่งออกหรือนำเข้า</Phr>
      </p>
      <div className="auto-form">
        <span>โปรแกรม</span>
        <span className="auto-tool">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void pickAnyExe().then((tool) => tool && edit({ tool }))}
            data-auto-tool
          >
            <IcFile size={14} />
            {draft.tool ? "เปลี่ยน" : "เลือกไฟล์ .exe"}
          </button>
          <span data-elip title={draft.tool}>
            {draft.tool || "ยังไม่ได้เลือก"}
          </span>
        </span>
        <span>เรียกเมื่อ</span>
        <Seg
          small
          label="เรียกเมื่อไร"
          value={draft.when}
          onChange={(when) => edit({ when })}
          options={[
            { value: "each", label: marked(<IbTick size={12} />, "เสร็จแต่ละเรื่อง") },
            { value: "all", label: marked(<IcFlag size={12} />, "หมดคิว") },
          ]}
        />
        <span className="auto-top">ส่งอะไรให้</span>
        <Args draft={draft} edit={edit} slots={shown?.slots ?? []} />
        <span>คำสั่งเต็ม</span>
        {shown ? (
          <code className="auto-line brk" data-auto-line>
            {shown.line || "เลือกโปรแกรมก่อน"}
          </code>
        ) : (
          <Skel w="100%" h={34} r={8} />
        )}
      </div>
      {shown?.problem && draft.tool && (
        <p className="auto-bad" role="alert" data-auto-why>
          <IcWarn size={13} />
          <Phr>{shown.problem}</Phr>
        </p>
      )}
      <div className="auto-go">
        {saved.on && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void tools.saveCommand({ ...saved, on: false }).then((ok) => ok && edit({ on: false }))}
            data-auto-off
          >
            <IbCross size={13} />
            ปิดคำสั่งนี้
          </button>
        )}
        {saved.on && same ? (
          <span className="auto-live" role="status" data-auto-live>
            <IbTick size={13} />
            เปิดใช้อยู่
          </span>
        ) : (
          <button
            type="button"
            className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => !why && setAsking(true)}
            data-auto-enable
          >
            <IbPlay size={13} />
            {saved.on ? "เปลี่ยนเป็นคำสั่งนี้" : "เปิดใช้"}
          </button>
        )}
      </div>
      {asking && shown && (
        <Dialog
          open
          confirm
          width={560}
          onClose={() => setAsking(false)}
          title={titled(<IcTerminal size={17} />, "ให้โปรแกรมเรียกคำสั่งนี้เอง")}
          actions={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)} data-auto-no>
                <IbCross size={14} />
                ยกเลิก
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void confirm()} data-auto-yes>
                <IbPlay size={14} />
                เปิดใช้คำสั่งนี้
              </button>
            </>
          }
        >
          <div className="enc-dlg" data-enc-dlg="autocmd">
            <code className="auto-line brk" data-auto-seen>
              {shown.line}
            </code>
            <p>
              <Phr>
                {(draft.when === "each" ? "เรียกทุกครั้งที่แปลงเสร็จหนึ่งเรื่อง" : "เรียกครั้งเดียวเมื่อหมดคิว") +
                  " โดยไม่ถามอีก โปรแกรมที่เลือกทำอะไรกับไฟล์ได้เท่ากับที่เปิดเอง"}
              </Phr>
            </p>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Args({
  draft,
  edit,
  slots,
}: {
  draft: AfterCommand;
  edit: (p: Partial<AfterCommand>) => void;
  slots: string[];
}) {
  const set = (i: number, v: string) => edit({ args: draft.args.map((a, k) => (k === i ? v : a)) });
  return (
    <div className="auto-args" data-auto-args={draft.args.length}>
      {draft.args.map((a, i) => (
        // ลำดับคือตัวตนของช่อง ไม่มีการสลับที่
        <div key={i}>
          <ThaiInput
            value={a}
            label={`ช่องที่ ${i + 1}`}
            onChange={(v) => set(i, v)}
            inputProps={{ "data-auto-arg": i }}
          />
          <button
            type="button"
            className="ib"
            aria-label={`เอาช่องที่ ${i + 1} ออก`}
            title="เอาช่องนี้ออก"
            onClick={() => edit({ args: draft.args.filter((_, k) => k !== i) })}
          >
            <IcMinus size={13} />
          </button>
        </div>
      ))}
      <div className="auto-slots">
        {slots.map((s) => (
          <button
            key={s}
            type="button"
            className="btn btn-ghost btn-xs"
            title={`เพิ่มช่องที่ส่ง${WHAT[s] ?? s}`}
            onClick={() => edit({ args: [...draft.args, `{${s}}`] })}
            data-auto-slot={s}
          >
            <IcPlus size={11} />
            {WHAT[s] ?? s}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => edit({ args: [...draft.args, ""] })}
          data-auto-slot=""
        >
          <IcPlus size={11} />
          พิมพ์เอง
        </button>
      </div>
    </div>
  );
}
