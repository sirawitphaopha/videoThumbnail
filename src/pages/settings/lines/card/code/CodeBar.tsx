/* แถวปุ่มของช่องโค้ด ขนาดตัวหนังสือ วิธีดู ปุ่มเล่น จำนวนบรรทัด คัดลอก และขยาย (BUGS ข้อ 1225.7)
   ทุกปุ่มเปลี่ยนแค่วิธีอ่าน ไฟล์จริงไม่ถูกแก้ · แถวเดียวทุกขนาดจอ ชื่อปุ่มขึ้นเมื่อช่องกว้างพอ (src/styles/file-card/code.css) */
import { useState } from "react";
import { copyText } from "../../../../../components/CtxMenu";
import { IbTick, IcCopy, IcExpand } from "../../../../../components/icons";
import { useToast } from "../../../../../components/Toasts";
import { Keep } from "../../../../../components/ui";
import { fmt } from "../../lineCalc";
import type { Only } from "../cardData";
import { ic } from "../cardIcons";
import { Why } from "../Sec";
import { SIZE_MAX, SIZE_MIN, type Look } from "./codeLook";
import { Tool } from "./Tool";
import type { usePlay } from "./usePlay";
import type { useRows } from "./useRows";

type Props = {
  look: Look;
  save: (x: Partial<Look>) => void;
  rows: ReturnType<typeof useRows>;
  play: ReturnType<typeof usePlay>;
  only: Only;
  onOnly: (k: Only) => void;
  /** เนื้อไฟล์จริง ว่างคือยังเปิดไม่ได้ */ text: string;
  onDice: () => void;
  onStop: () => void;
  full: boolean;
  onFull: () => void;
};

function SizeTools({ look, save }: Pick<Props, "look" | "save">) {
  return (
    <>
      <Tool
        id="smaller"
        name="เล็กลง"
        label="ตัวหนังสือเล็กลง"
        off={look.size <= SIZE_MIN}
        onClick={() => save({ size: look.size - 1 })}
      >
        <ic.smaller size={17} />
      </Tool>
      <Tool
        id="bigger"
        name="ใหญ่ขึ้น"
        label="ตัวหนังสือใหญ่ขึ้น"
        off={look.size >= SIZE_MAX}
        onClick={() => save({ size: look.size + 1 })}
      >
        <ic.bigger size={17} />
      </Tool>
    </>
  );
}

function ViewTools({ look, save, rows, only, onOnly }: Props) {
  const { short } = rows;
  return (
    <>
      <Tool
        id="wrap"
        name="ตัดบรรทัด"
        label="ตัดบรรทัดยาวให้พอดีช่อง"
        on={look.wrap}
        onClick={() => save({ wrap: !look.wrap })}
      >
        <ic.wrap />
      </Tool>
      <Tool
        id="pack"
        name="บีบอัด"
        label="บีบอัด รวมบรรทัดที่ถูกถ่างออกให้กลับมาติดกัน ไฟล์จริงไม่เปลี่ยน"
        on={look.pack}
        onClick={() => {
          save({ pack: !look.pack });
          rows.forget();
        }}
      >
        <ic.pack />
      </Tool>
      <Tool
        id="fold"
        name={<Keep all={["พับ", "กาง"]}>{short ? "กาง" : "พับ"}</Keep>}
        label={short ? "กางโค้ดทุกก้อน" : "พับโค้ดให้สั้น เหลือบรรทัดแรกของแต่ละก้อน"}
        on={short}
        off={!rows.canFold}
        onClick={rows.toggleShort}
      >
        <ic.fold />
      </Tool>
      <Tool
        id="code"
        name="เฉพาะโค้ด"
        label="ดูเฉพาะโค้ด ซ่อนความเห็นกับบรรทัดว่าง"
        on={only === "code"}
        onClick={() => onOnly(only === "code" ? "" : "code")}
      >
        <ic.code />
      </Tool>
      <Tool
        id="note"
        name="เฉพาะความเห็น"
        label="ดูเฉพาะความเห็น"
        on={only === "note"}
        onClick={() => onOnly(only === "note" ? "" : "note")}
      >
        <ic.note />
      </Tool>
      <Tool id="map" name="แผนที่" label="แผนที่ย่อของไฟล์" on={look.map} onClick={() => save({ map: !look.map })}>
        <ic.map />
      </Tool>
    </>
  );
}

function PlayTools({ play, text, onDice, onStop }: Props) {
  return (
    <>
      <Tool
        id="play"
        name={<Keep all={["เล่น", "พัก"]}>{play.run ? "พัก" : "เล่น"}</Keep>}
        label={play.run ? "พักการพิมพ์" : "เล่นพิมพ์โค้ดตั้งแต่บรรทัดแรก"}
        on={play.on}
        off={!text}
        onClick={play.toggle}
      >
        {play.run ? <ic.pause /> : <ic.play />}
      </Tool>
      {/* อยู่ในแถวตลอด กดได้ตอนกำลังเล่นหรือพัก ปุ่มข้าง ๆ จึงไม่ขยับ */}
      <Tool id="stop" name="หยุด" label="หยุดเล่น กลับมาเห็นทุกบรรทัด" off={!play.on} onClick={onStop}>
        <ic.stop size={13} />
      </Tool>
      <Tool id="dice" name="สุ่มไฟล์" label="สุ่มไฟล์โค้ดมาอ่าน" onClick={onDice}>
        <ic.dice />
      </Tool>
    </>
  );
}

/** ทั้งไฟล์มีกี่บรรทัด ตอนนี้เห็นกี่บรรทัด */
function Count({ total, seen, pack }: { total: number; seen: number; pack: boolean }) {
  const less = seen < total;
  return (
    <span className="fc-packed" data-fc-packed>
      {less && <>{fmt(total)} → </>}
      <b>{fmt(seen)} บรรทัด</b>
      {less ? ` ลด ${Math.round((1 - seen / total) * 100)}%` : pack && " ไม่มีอะไรให้บีบ"}
    </span>
  );
}

function CopyAll({ text }: { text: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const copy = () =>
    copyText(text)
      .then(() => {
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      })
      .catch((e: unknown) => toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: String(e) }));
  return (
    <button
      type="button"
      className="btn btn-ghost fc-end"
      disabled={!text}
      onClick={() => void copy()}
      title={done ? "คัดลอกแล้ว" : "คัดลอกโค้ดทั้งไฟล์"}
      aria-label="คัดลอกโค้ดทั้งไฟล์"
      data-fc-copy
    >
      {done ? <IbTick size={15} /> : <IcCopy size={15} />}
      <span className="fc-btnname">คัดลอก</span>
    </button>
  );
}

export default function CodeBar(p: Props) {
  const { full } = p,
    label = full ? "ย่อกลับ" : "ขยายเต็มหน้าต่าง";
  return (
    <div className="fc-codebar">
      <SizeTools {...p} />
      <span className="fc-cut" />
      <ViewTools {...p} />
      <span className="fc-cut" />
      <PlayTools {...p} />
      <Why of="tools" />
      <span className="fc-gap" />
      {p.text && <Count total={p.rows.total} seen={p.rows.lines.length} pack={p.look.pack} />}
      <CopyAll text={p.text} />
      <button
        type="button"
        className="btn btn-ghost fc-end"
        onClick={p.onFull}
        title={label}
        aria-label={label}
        data-fc-full
      >
        <IcExpand size={14} />
        <span className="fc-btnname">
          <Keep all={["ขยาย", "ย่อกลับ"]}>{full ? "ย่อกลับ" : "ขยาย"}</Keep>
        </span>
      </button>
    </div>
  );
}
