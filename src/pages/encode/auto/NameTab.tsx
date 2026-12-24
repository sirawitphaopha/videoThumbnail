/* แม่แบบชื่อไฟล์ใหม่ แยกโฟลเดอร์ย่อยด้วยเครื่องหมาย \ (แผน encode ชั้น 5.4) · เรื่องที่ตั้งชื่อเองไว้ใช้ชื่อนั้น */
import { useEffect, useState } from "react";
import { IbTick, IcPlus } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import ThaiInput from "../../../components/ThaiInput";
import { Phr } from "../../../components/ui";
import { autoApi } from "../../../lib/api/auto";
import type { EncodePg } from "../useEncodePage";

const SLOTS = [
  ["name", "ชื่อไฟล์เดิม"],
  ["title", "ชื่อเรื่อง"],
  ["preset", "ชื่อชุด"],
  ["codec", "ชนิดภาพ"],
  ["res", "ความละเอียด"],
  ["date", "วันที่"],
] as const;
const SAMPLE: Record<string, string> = {
  name: "Movie.2024",
  title: "Movie",
  preset: "ดูที่ทีวี",
  codec: "HEVC",
  res: "1080p",
  date: "2026-12-24",
};
const example = (rule: string) =>
  (rule.trim() || "{name}").replace(/\{(\w+)\}/g, (all, s: string) => SAMPLE[s] ?? all) + ".mkv";

export default function NameTab({ pg }: { pg: EncodePg }) {
  const saved = pg.set.nameRule ?? "",
    [rule, setRule] = useState(saved),
    [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    autoApi.nameCheck(rule).then(
      (why) => live && setBad(why),
      () => live && setBad(null),
    );
    return () => {
      live = false;
    };
  }, [rule]);
  const dirty = rule.trim() !== saved;
  const save = () => {
    if (!bad && dirty) void pg.saveSet({ nameRule: rule.trim() });
  };
  return (
    <>
      <p className="small">
        <Phr>ใช้กับเรื่องที่ไม่ได้ตั้งชื่อเอง เว้นว่างไว้คือใช้ชื่อเดิม ใส่เครื่องหมาย \ เพื่อแยกโฟลเดอร์ย่อยใต้ที่เก็บไฟล์ใหม่ ออกไปนอกที่เก็บไม่ได้</Phr>
      </p>
      <div className="auto-name">
        <ThaiInput
          value={rule}
          label="แม่แบบชื่อไฟล์"
          placeholder="{name}"
          err={!!bad}
          onChange={setRule}
          onKeyDown={(e) => e.key === "Enter" && save()}
          inputProps={{ "data-auto-rule": "" }}
        />
        <button
          type="button"
          className={"btn btn-sm " + (bad || !dirty ? "btn-wait" : "btn-main")}
          aria-disabled={!!bad || !dirty || undefined}
          title={bad ?? (dirty ? undefined : "ยังไม่ได้เปลี่ยน")}
          onClick={save}
          data-auto-rule-save
        >
          <IbTick size={13} />
          {dirty ? "บันทึก" : "บันทึกแล้ว"}
        </button>
      </div>
      <div className="auto-slots">
        {SLOTS.map(([s, label]) => (
          <button
            key={s}
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setRule((r) => `${r}{${s}}`)}
            data-auto-name-slot={s}
          >
            <IcPlus size={11} />
            {label}
          </button>
        ))}
      </div>
      {bad ? (
        <p className="auto-bad" role="alert" data-auto-rule-bad>
          <IcWarn size={13} />
          <Phr>{bad}</Phr>
        </p>
      ) : (
        <p className="auto-sample">
          ตัวอย่าง <code data-auto-sample>{example(rule)}</code>
        </p>
      )}
    </>
  );
}
