/* แท็บชื่อข้อ ในหัวข้อเมนูคลิกขวาของหน้าตั้งค่า (BUGS ข้อ 491.4)
   พี่กันสั่ง 13 ธ.ค. 2569 "ใช่ เเละสร้างเป็นอีกแทบเเยกในหน้าคลิกขวานั้นเเหละ" ต่อจากที่แคลร์ทวนความเข้าใจห้าข้อ
   ① รวมชื่อข้อคลิกขวาทุกเมนูไว้จุดเดียว (src/lib/ctxLabels.json) ② แก้ชื่อที่นี่แล้วทุกเมนูที่ใช้ชื่อนั้นเปลี่ยนตาม
   ③ ชื่อที่ความหมายเดียวกันอยู่ติดกันเป็นกลุ่ม เห็นว่าเขียนต่างกันกี่แบบ (ROADMAP ข้อ 89) ④ แก้ได้เฉพาะโหมดพัฒนา บันทึกแล้วเขียนกลับไฟล์ ตัวติดตั้งดูได้อย่างเดียว
   ปุ่มบันทึกบอกทุกจังหวะตามสกิล save-status กำลังบันทึก บันทึกแล้ว (หายเอง) บันทึกไม่สำเร็จ (ค้างจนแก้ใหม่) */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import SearchBox from "../../components/SearchBox";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495 พี่กันทัก "สระอูโดนตัด ฝากดูเรื่องสระด้วย")
import ThaiInput from "../../components/ThaiInput";
import { Phr } from "../../components/ui";
import { ctxLabelsApi } from "../../lib/api";
import { CTX_LABELS, ctxLabelsText, ctxLabelsVersion, onCtxLabelsChange, setCtxLabels } from "../../lib/ctxLabels";
import USES from "../../lib/ctxLabelUses.json";

/** แก้ได้เฉพาะโหมดพัฒนา · ตัวตรวจตั้ง window.__ctxLabelsReadOnly ลองแบบตัวติดตั้งได้ */
const canEdit = () => import.meta.env.DEV && !(window as { __ctxLabelsReadOnly?: boolean }).__ctxLabelsReadOnly;
/** กลุ่มตามรหัส ตัดเลขท้ายออก (watch watch2 watch3 อยู่กลุ่ม watch) */
const groupOf = (k: string) => k.replace(/\d+$/, "");

export default function CtxLabelsTab() {
  useSyncExternalStore(onCtxLabelsChange, ctxLabelsVersion);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [st, setSt] = useState<{ s: "idle" | "busy" | "ok" | "err"; msg?: string }>({ s: "idle" });
  const okTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(okTimer.current), []);
  const edit = canEdit();
  const cur = CTX_LABELS as Record<string, string>;
  const keys = Object.keys(cur);
  const groups: { g: string; keys: string[] }[] = [];
  for (const k of keys) {
    const g = groupOf(k),
      last = groups[groups.length - 1];
    if (last && last.g === g) last.keys.push(k);
    else groups.push({ g, keys: [k] });
  }
  const uses = USES as Record<string, string[]>;
  const word = q.trim().toLowerCase();
  const hit = (k: string) =>
    !word ||
    (draft[k] ?? cur[k]).toLowerCase().includes(word) ||
    k.toLowerCase().includes(word) ||
    (uses[k] ?? []).some((u) => u.toLowerCase().includes(word));
  const shown = groups.map((x) => ({ ...x, keys: x.keys.filter(hit) })).filter((x) => x.keys.length);
  const changed = Object.keys(draft).filter((k) => draft[k] !== cur[k]);
  const empty = changed.filter((k) => !draft[k].trim());
  const variants = groups.filter((x) => x.keys.length > 1).length;

  const save = async () => {
    if (!changed.length || st.s === "busy") return;
    if (empty.length) {
      setSt({ s: "err", msg: "ชื่อข้อว่างไม่ได้ เมนูจะมีข้อที่ไม่มีชื่อ" });
      return;
    }
    setSt({ s: "busy" });
    const next = { ...cur, ...Object.fromEntries(changed.map((k) => [k, draft[k]])) };
    try {
      await ctxLabelsApi.save(ctxLabelsText(next));
      setCtxLabels(next);
      setDraft({});
      setSt({ s: "ok" });
      window.clearTimeout(okTimer.current);
      okTimer.current = window.setTimeout(() => setSt((x) => (x.s === "ok" ? { s: "idle" } : x)), 2200);
    } catch (e) {
      setSt({ s: "err", msg: String(e) });
    }
  };

  return (
    <div className="ctxlab" data-ctxlabels>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>{`ชื่อข้อของเมนูคลิกขวาทุกเมนู ${keys.length} ชื่อ ชื่อที่ความหมายเดียวกันอยู่กลุ่มเดียวกัน มี ${variants} กลุ่มที่เขียนต่างกันหลายแบบ ${edit ? "แก้ชื่อที่นี่แล้วทุกเมนูที่ใช้ชื่อนั้นเปลี่ยนตาม" : "ตัวติดตั้งดูได้อย่างเดียว แก้ได้ในโหมดพัฒนา"}`}</Phr>
      </div>
      <div className="ctxlab-top">
        <SearchBox value={q} onChange={setQ} placeholder="ค้นชื่อข้อหรือเมนู" label="ค้นชื่อข้อ" width={260} />
        <span className={"tips-mode " + (edit ? "on" : "")} data-ctxlab-mode={edit ? "edit" : "view"}>
          {edit ? "แก้ได้ โหมดพัฒนา" : "ดูได้อย่างเดียว"}
        </span>
        {edit && (
          <>
            <button
              type="button"
              className={"btn btn-sm " + (changed.length ? "btn-ghost" : "btn-wait")}
              aria-disabled={!changed.length || undefined}
              title={changed.length ? "ทิ้งที่แก้ทั้งหมด" : "ยังไม่ได้แก้อะไร"}
              onClick={() => {
                if (changed.length) {
                  setDraft({});
                  setSt({ s: "idle" });
                }
              }}
              data-ctxlab-revert
            >
              กลับชื่อเดิม
            </button>
            <button
              type="button"
              className={"btn btn-sm " + (changed.length && st.s !== "busy" ? "btn-main" : "btn-wait")}
              aria-disabled={!changed.length || st.s === "busy" || undefined}
              title={
                st.s === "busy"
                  ? "กำลังเขียนไฟล์ชื่อข้อ"
                  : changed.length
                    ? `เขียนลงไฟล์ src/lib/ctxLabels.json แก้ไว้ ${changed.length} ชื่อ`
                    : "ยังไม่ได้แก้อะไร"
              }
              onClick={() => void save()}
              data-ctxlab-save={st.s}
            >
              {st.s === "busy"
                ? "กำลังบันทึก…"
                : st.s === "ok"
                  ? "บันทึกแล้ว"
                  : changed.length
                    ? `บันทึก ${changed.length} ชื่อ`
                    : "บันทึก"}
            </button>
          </>
        )}
      </div>
      {st.s === "err" && (
        <div className="stat warn" role="alert" data-ctxlab-err>
          <Phr>{`บันทึกไม่สำเร็จ ${st.msg ?? ""}`}</Phr>
        </div>
      )}
      {!shown.length && <div className="small" data-ctxlab-none>{`ไม่มีชื่อข้อที่ตรงกับคำว่า ${q.trim()}`}</div>}
      {shown.map((x) => (
        <section key={x.g} className={"ctxlab-grp" + (x.keys.length > 1 ? " many" : "")} data-ctxlab-group={x.g}>
          {groups.find((y) => y.g === x.g)!.keys.length > 1 && (
            <div
              className="small ctxlab-many"
              data-ctxlab-many
            >{`เขียนต่างกัน ${groups.find((y) => y.g === x.g)!.keys.length} แบบ`}</div>
          )}
          {x.keys.map((k) => (
            <div key={k} className="ctxlab-row" data-ctxlab-row={k}>
              {edit ? (
                <ThaiInput
                  className={draft[k] != null && draft[k] !== cur[k] ? "ctxlab-dirty" : undefined}
                  value={draft[k] ?? cur[k]}
                  label={`ชื่อข้อ ${k}`}
                  onChange={(v) => {
                    setDraft((d) => ({ ...d, [k]: v }));
                    if (st.s !== "busy") setSt({ s: "idle" });
                  }}
                />
              ) : (
                <span className="ctxlab-name">{cur[k]}</span>
              )}
              <span className="small ctxlab-uses" data-ctxlab-uses>
                <Phr>{(uses[k] ?? []).join(" ")}</Phr>
              </span>
              <code className="ctxlab-key">{k}</code>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
