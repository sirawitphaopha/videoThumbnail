/* หน้าต่างแก้แท็กหนึ่งกลุ่ม ชื่อ ความหมาย คำที่นับเป็นแท็กนี้ คำในชื่อเรื่องญี่ปุ่นที่ใช้แนะนำ ซ่อนจากตัวกรอง (BUGS ข้อ 584.145 584.149)
   คำทีละป้าย กด Enter เพิ่ม · ชื่อซ้ำกลุ่มอื่นบันทึกไม่ได้ บอกเหตุผลที่ปุ่ม */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { Switch } from "../../components/ui";
import { IbTick, IcClose } from "../../components/icons";
import { TAG_CATS, normTag, tagConfig, type TagGroup } from "../../lib/tagGroups";
import Dropdown from "../../components/Dropdown";

/** ช่องคำแบบป้ายทีละคำ กด Enter เพิ่ม กดกากบาทเอาออก · ไม่แยกด้วยจุลภาค คำของเว็บบางคำมีจุลภาคในตัว (3P, 4P) แยกแล้วไม่ตรงคำเดิม */
function WordList(p: { label: string; list: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [q, setQ] = useState("");
  const add = () => {
    const w = q.trim();
    if (w && !p.list.some((x) => normTag(x) === normTag(w))) p.onChange([...p.list, w]);
    setQ("");
  };
  return (
    <div className="javfld">
      <span>{p.label}</span>
      <div className="javtag-pool" style={{ marginTop: 0, marginBottom: 6 }}>
        {p.list.length === 0 && (
          <span className="small" style={{ color: "var(--txt3)" }}>
            ยังไม่มีคำ
          </span>
        )}
        {p.list.map((w) => (
          <span key={w} className="javtag-word">
            {w}
            <button
              type="button"
              className="javtag-word-x"
              aria-label={`เอา ${w} ออก`}
              title={`เอา ${w} ออก`}
              onClick={() => p.onChange(p.list.filter((x) => x !== w))}
            >
              <IcClose size={9} />
            </button>
          </span>
        ))}
      </div>
      <ThaiInput
        label={p.label}
        value={q}
        onChange={setQ}
        placeholder={p.placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
}

export default function SetJavTagEdit(p: {
  group: TagGroup | null;
  /** ค่าที่ส่งมาเป็นแท็กใหม่ที่เติมชื่อไว้ให้ ยังไม่มีในตาราง */ fresh?: boolean;
  onSave: (oldName: string, g: TagGroup) => void;
  onClose: () => void;
}) {
  const g0 = p.group;
  const [name, setName] = useState(g0?.name ?? "");
  const [meaning, setMeaning] = useState(g0?.meaning ?? "");
  const [words, setWords] = useState<string[]>(g0?.words ?? []);
  const [hints, setHints] = useState<string[]>(g0?.hints ?? []);
  const [hidden, setHidden] = useState(g0?.hidden ?? false);
  const [cat, setCat] = useState(g0?.cat ?? "");
  const dup = tagConfig().groups.some(
    (g) => normTag(g.name) === normTag(name) && normTag(g.name) !== normTag(g0?.name ?? ""),
  );
  const why = !name.trim() ? "ใส่ชื่อแท็กก่อน" : dup ? `มีแท็ก ${name.trim()} อยู่แล้ว` : null;

  return (
    <Dialog
      open
      onClose={p.onClose}
      title={g0 && !p.fresh ? `แก้แท็ก #${g0.name}` : "สร้างแท็กใหม่"}
      width={560}
      splitActions
      actions={
        <>
          <button
            type="button"
            className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => {
              if (!why)
                p.onSave(g0?.name ?? "", { name: name.trim(), meaning: meaning.trim(), words, hints, hidden, cat });
            }}
            data-jav-tag-edit-save
          >
            <IbTick size={14} />
            บันทึก
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose}>
            <IcClose size={12} />
            ยกเลิก
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 10, textAlign: "left" }} data-jav-tag-edit>
        <label className="javfld">
          <span>ชื่อแท็กที่ขึ้นบนจอ</span>
          <ThaiInput label="ชื่อแท็ก" value={name} onChange={setName} placeholder="เช่น Anal" autoFocus />
        </label>
        <div className="javfld">
          <span>หมวด</span>
          <Dropdown
            label="หมวด"
            value={cat}
            onChange={setCat}
            options={[{ value: "", label: "ไม่มีหมวด" }, ...TAG_CATS.map((c) => ({ value: c.id, label: c.label }))]}
          />
        </div>
        <label className="javfld">
          <span>ความหมาย</span>
          <ThaiInput label="ความหมาย" value={meaning} onChange={setMeaning} placeholder="อธิบายสั้น ๆ ภาษาไทย" />
        </label>
        <WordList
          label="คำที่นับเป็นแท็กนี้ ทุกภาษาทุกเว็บ"
          list={words}
          onChange={setWords}
          placeholder="พิมพ์คำแล้วกด Enter เช่น Anal Sex"
        />
        <WordList
          label="คำในชื่อเรื่องญี่ปุ่นที่ใช้แนะนำแท็กนี้ (คำญี่ปุ่นข้างบนนับให้แล้ว)"
          list={hints}
          onChange={setHints}
          placeholder="พิมพ์คำแล้วกด Enter เช่น 2穴"
        />
        <Switch on={hidden} onChange={setHidden} label="ซ่อนจากตัวกรอง (แท็กที่ไม่ใช่เนื้อหา เช่น 4K) ข้อมูลยังเก็บ" />
      </div>
    </Dialog>
  );
}
