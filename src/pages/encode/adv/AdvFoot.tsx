/* คำสั่งจริงที่จะรัน อยู่ล่างหน้าต่างตลอด กดค่าในคำสั่งแล้วพาไปที่ช่อง (BUGS ข้อ 1075 · รายงานข้อ 15.1.4 15.2.2)
   คำสั่งมาจาก venc_command_parts เท่านั้น หน้าจอไม่ต่อเอง · ยาวเลื่อนในกรอบตัวเอง กรอบสูงเท่าเดิมเสมอ */
import { useRef, useState } from "react";
import { IbPencil, IbTick, IcCopy, IcFile, IcKeyboard, IcPaste } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import ThaiInput from "../../../components/ThaiInput";
import { Keep } from "../../../components/ui";
import type { CommandPart } from "../../../lib/api";
import { kb } from "../../../lib/popup";
import { tip } from "../../../lib/tips";
import { pickEncodedVideo } from "../pick";
import type { Adv } from "./useAdv";

export default function AdvFoot({ adv }: { adv: Adv }) {
  const { video, setExtra, about, setOver, command } = adv,
    extraBad = about("extra")[0],
    text = command.runs?.map((run) => run.map((p) => p.text).join("")).join("\n") ?? "";
  const [copied, setCopied] = useState(false),
    timer = useRef(0);
  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      adv.pg.acts.bad(e, "คัดลอกคำสั่งไม่ได้");
    }
  };
  return (
    <div className="adv-foot">
      <div className="adv-footbar">
        <span className="adv-flabel">
          <IcKeyboard size={15} />
          คำสั่งจริง
          <InfoTip title="คำสั่งจริง" tip={tip("encode.adv.command")} />
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-disabled={!text || undefined}
          title={text ? "คัดลอกคำสั่งทั้งหมด" : "ยังไม่มีคำสั่งให้คัดลอก"}
          onClick={() => void copy()}
          data-adv-copy
        >
          <Keep all={["คัดลอก", "คัดลอกแล้ว"]} icon={copied ? <IbTick size={14} /> : <IcCopy size={14} />}>
            {copied ? "คัดลอกแล้ว" : "คัดลอก"}
          </Keep>
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="วางคำสั่งหรือค่าที่คนอื่นแชร์ แล้วเติมช่องให้"
          onClick={() => setOver({ kind: "paste", path: null })}
          data-adv-paste
        >
          <IcPaste size={14} />
          วางคำสั่ง
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="อ่านค่าที่ x264 หรือ x265 ฝังไว้ในหนังเรื่องอื่น"
          onClick={() => void pickEncodedVideo().then((path) => path && setOver({ kind: "paste", path }))}
          data-adv-from
        >
          <IcFile size={14} />
          ดึงค่าจากไฟล์
        </button>
        <span className="adv-flabel">
          <IbPencil size={14} />
          พิมพ์ค่าเพิ่มเอง
          <InfoTip title="พิมพ์ค่าเพิ่มเอง" tip={tip("encode.adv.extra")} />
        </span>
        <ThaiInput
          className="adv-extra"
          fontSize={13}
          value={video.extra}
          onChange={setExtra}
          label="พิมพ์ค่าเพิ่มเอง"
          placeholder={adv.exe.id ? "ชื่อเต็มขึ้นต้นด้วยขีดคู่ เช่น --keyint 240" : "ตัวเลือกของ ffmpeg เช่น -g 240"}
          err={!!extraBad?.block}
          title={extraBad?.text}
          inputProps={{ "data-adv-extra": "" }}
        />
      </div>
      <Command adv={adv} why={extraBad?.block ? extraBad.text : null} />
    </div>
  );
}

function Command({ adv, why }: { adv: Adv; why: string | null }) {
  const { command, it, stuck } = adv,
    { runs, error, busy } = command,
    // ค่าที่พิมพ์ค้างไว้ยังไม่ลงงาน คำสั่งที่เห็นจึงเป็นของค่าก่อนหน้า ต้องบอก
    note = why ?? (Object.keys(adv.typed).length && runs ? "คำสั่งนี้ยังไม่รวมค่าที่ใส่ผิด" : null);
  return (
    <div
      className={"adv-cmd" + (busy || stuck ? " old" : "")}
      data-adv-cmd
      data-busy={busy ? "" : undefined}
      data-none={runs?.length ? undefined : ""}
      tabIndex={0}
      aria-label="คำสั่งจริง"
    >
      {note && <p className="bad">{note}</p>}
      {!it ? (
        <p>เพิ่มไฟล์เข้าคิวก่อน จึงเห็นคำสั่งจริง</p>
      ) : error ? (
        <p className="bad">{error}</p>
      ) : (
        runs?.map((run, i) => (
          <div key={i} data-adv-run={i}>
            {run.map((p, j) => (
              <Part key={j} p={p} adv={adv} />
            ))}
          </div>
        ))
      )}
    </div>
  );
}

const ELSEWHERE: Record<string, string> = { hdr: "ตั้งที่หัวข้อไฟล์จะออกมาเป็น ในหน้า encode" };
function Part({ p, adv }: { p: CommandPart; adv: Adv }) {
  const { find, states } = adv;
  if (!p.field) return <span className="adv-dim">{p.text}</span>;
  const away = ELSEWHERE[p.field];
  if (away)
    return (
      <span className="adv-chip" title={away} data-adv-chip={p.field}>
        {p.text}
      </span>
    );
  const go = () => {
    // สี่อย่างนี้ไม่ได้เป็นแถวในรายการ
    if (p.field === "encoder") document.querySelector<HTMLElement>("[data-adv-codec] .dd")?.focus();
    else if (p.field === "exe") document.querySelector<HTMLElement>("[data-adv-exe] .dd")?.focus();
    else if (p.field === "extra") document.querySelector<HTMLElement>("[data-adv-extra]")?.focus();
    else find.goto(p.field);
  };
  const edited = states.some((s) => s.changed && s.field.name === p.field);
  return (
    <span
      className={"adv-chip" + (edited ? " mine" : "")}
      title={p.field === "exe" ? "ไปที่ช่องเข้ารหัสด้วย" : `ไปที่ช่อง ${p.field}`}
      data-adv-chip={p.field}
      {...kb(go)}
    >
      {p.text}
    </span>
  );
}
