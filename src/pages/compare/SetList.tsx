/* ชุดเทียบที่บันทึกไว้ เปิด เปลี่ยนชื่อ ลบ (แผน encode ชั้น 4.1) · ลบแค่รายการ ไฟล์หนังไม่โดน
   ใช้ทั้งในเมนูบนแถบชื่อและในหน้าว่าง */
import { useCallback, useEffect, useState } from "react";
import { IbCross, IbPencil, IbTrash, IcLayers, IcRefresh } from "../../components/icons";
import { IcWarn } from "../../components/icons/encode";
import ThaiInput from "../../components/ThaiInput";
import { Phr } from "../../components/ui";
import { compareApi, type CompareSet } from "../../lib/api/compare";
import { fmtDateTime } from "../../lib/format";
import { problemOf } from "../encode/problem";

/** อ่านใหม่ทุกครั้งที่เปิดรายการ · trouble อ่านไม่ได้ ไม่ใช่ไม่มีชุด */
export function useSets(on: boolean) {
  const [items, setItems] = useState<CompareSet[] | null>(null),
    [trouble, setTrouble] = useState("");
  const load = useCallback(async () => {
    try {
      const got = await compareApi.sets();
      setItems(got.items);
      setTrouble(got.broken ?? "");
    } catch (e) {
      const p = problemOf(e, "อ่านชุดที่บันทึกไว้ไม่ได้");
      setTrouble([p.title, ...p.detail].join(" "));
    }
  }, []);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- ค่ามาหลังรอคำตอบ
    if (on) void load();
  }, [on, load]);
  return { items, trouble, load };
}
export type Sets = ReturnType<typeof useSets>;

type ListProps = { sets: Sets; now: string; onOpen: (s: CompareSet) => void };
export function SetList({ sets, now, onOpen }: ListProps) {
  const { items, trouble, load } = sets;
  if (trouble)
    return (
      <div className="cmp-trouble" role="alert" data-cmp-broken>
        <IcWarn size={18} />
        <span>
          <b>อ่านชุดที่บันทึกไว้ไม่ได้</b>
          <Phr>{trouble}</Phr>
        </span>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void load()}>
          <IcRefresh size={14} />
          ลองใหม่
        </button>
      </div>
    );
  if (!items)
    return (
      <div className="cmp-sets" aria-label="กำลังอ่านชุดที่บันทึกไว้">
        {[58, 72, 46].map((w) => (
          <span key={w} className="cmp-set">
            <span className="cmp-setin">
              <span className="skel" style={{ width: `${w}%`, height: 12 }} />
              <span className="skel" style={{ width: "70%", height: 9 }} />
            </span>
          </span>
        ))}
      </div>
    );
  if (!items.length)
    return (
      <p className="cmp-none" data-cmp-nosets>
        <IcLayers size={18} />
        ยังไม่มีชุดที่บันทึกไว้ กดบันทึกเป็นชุดแล้วกลับมาเปิดดูได้จากที่นี่
      </p>
    );
  return (
    <div className="cmp-sets">
      {items.map((s) => (
        <SetRow key={s.id} s={s} on={s.id === now} onOpen={() => onOpen(s)} onDone={load} />
      ))}
    </div>
  );
}

type RowProps = { s: CompareSet; on: boolean; onOpen: () => void; onDone: () => Promise<void> };
function SetRow({ s, on, onOpen, onDone }: RowProps) {
  const [asking, setAsking] = useState(false),
    [naming, setNaming] = useState<string | null>(null),
    [bad, setBad] = useState("");
  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
      setBad("");
      await onDone();
    } catch (e) {
      const p = problemOf(e, "ทำไม่สำเร็จ");
      setBad([p.title, ...p.detail].join(" "));
    }
  };
  const named = () => {
    const name = naming?.trim();
    setNaming(null);
    if (name && name !== s.name) void run(() => compareApi.saveSet({ ...s, name }));
  };
  if (asking)
    return (
      <div className="cmp-set ask">
        <span className="cmp-setin">
          <b data-elip>ลบชุด {s.name}</b>
          <small>ลบแค่รายการ ไฟล์หนังอยู่ที่เดิม</small>
        </span>
        <button
          type="button"
          className="btn btn-sm btn-bad"
          onClick={() => void run(() => compareApi.removeSet(s.id))}
          data-cmp-setgone={s.id}
        >
          <IbTrash size={14} />
          ลบ
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAsking(false)}>
          <IbCross size={14} />
          ไม่ลบ
        </button>
      </div>
    );
  return (
    <div className={"cmp-set" + (on ? " on" : "")} data-cmp-set={s.id}>
      {naming === null ? (
        <button type="button" className="cmp-setin" title={s.name} onClick={onOpen} data-cmp-setopen={s.id}>
          <span className="cmp-setname">
            <IcLayers size={14} />
            <b data-elip>{s.name}</b>
          </span>
          <small>{bad || `${s.files.length} ไฟล์ ${s.frames.length} เฟรม บันทึก ${fmtDateTime(s.made / 1000)}`}</small>
        </button>
      ) : (
        <ThaiInput
          label="ชื่อชุด"
          value={naming}
          onChange={setNaming}
          autoFocus
          onBlur={named}
          onKeyDown={(e) => {
            if (e.key === "Enter") named();
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setNaming(null);
          }}
        />
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label="เปลี่ยนชื่อชุด"
        title="เปลี่ยนชื่อชุด"
        onClick={() => setNaming(s.name)}
        data-cmp-setname={s.id}
      >
        <IbPencil size={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="ลบชุดนี้"
        title="ลบชุดนี้"
        onClick={() => setAsking(true)}
        data-cmp-setdrop={s.id}
      >
        <IbTrash size={14} />
      </button>
    </div>
  );
}
