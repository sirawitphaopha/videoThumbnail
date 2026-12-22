/* แผงสรุปด้านขวา · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { IcSideHide, IcSideShow } from "../../components/icons";
import type { MiSection } from "../../lib/api/index";
import type { MiPic } from "./MiHead";

/** แผงสรุปด้านขวาของหน้า MediaInfo (BUGS ข้อ 29 · มอคอัป docs/mockups/batch9-pick.html แบบ 2 และ 3)
    กางอยู่ มีปก ค่าหลักจากข้อความ MediaInfo และรายชื่อหมวด · ย่อแล้วเหลือรายชื่อหมวดไว้กดกระโดด · ช่องที่ไม่มีค่าขึ้นขีด */
export default function MiSide({
  cov,
  sections,
  open,
  onToggle,
  onGo,
}: {
  cov: MiPic;
  sections: MiSection[];
  open: boolean;
  onToggle: () => void;
  onGo: (i: number) => void;
}) {
  const find = (k: string) => sections.find((s) => s.kind === k);
  const val = (s: MiSection | undefined, key: string) => s?.rows.find((r) => r[0] === key)?.[1] ?? "";
  const g = find("general"),
    v = find("video");
  const px = (x: string) => x.replace(/ pixels?$/, "");
  const pic = v
    ? [val(v, "Width") && val(v, "Height") ? `${px(val(v, "Width"))} × ${px(val(v, "Height"))}` : "", val(v, "Format")]
        .filter(Boolean)
        .join(" ")
    : "";
  const audio = sections
    .filter((s) => s.kind === "audio")
    .map((a) => [val(a, "Format"), val(a, "Channel(s)").replace(/ channels?$/, " ch")].filter(Boolean).join(" "))
    .join(", ");
  const subs = sections
    .filter((s) => s.kind === "text")
    .map((t) => val(t, "Format"))
    .filter(Boolean)
    .join(", ");
  const rows: [string, string][] = [
    ["ความยาว", val(g, "Duration")],
    ["ขนาดไฟล์", val(g, "File size")],
    ["ชนิดไฟล์", val(g, "Format")],
    ["ภาพ", pic],
    ["เสียง", audio],
    ["ซับ", subs],
  ];
  const tip = open ? "ย่อแผงสรุป ให้เหลือรายชื่อหมวด" : "กางแผงสรุป";
  return (
    <aside className={"miside" + (open ? "" : " off")} data-mi-side={open ? "open" : "closed"}>
      <div className="mis-head">
        <b>{open ? "สรุป" : "หมวด"}</b>
        <button type="button" className="icon-btn" aria-label={tip} title={tip} onClick={onToggle} data-mi-side-toggle>
          {open ? <IcSideHide /> : <IcSideShow />}
        </button>
      </div>
      {open && (
        <>
          {cov ? (
            <img
              className={"mis-cover" + (cov.free ? " free" : "")}
              src={cov.url}
              alt=""
              data-mi-sidecover={cov.free ? "file" : "shelf"}
            />
          ) : (
            <div className="mc none mis-cover" />
          )}
          <div className="mis-rows">
            {rows.map(([k, x]) => (
              <div key={k} className="mis-row">
                <span>{k}</span>
                <b>{x || "—"}</b>
              </div>
            ))}
          </div>
          <div className="mis-sub">ไปที่หมวด</div>
        </>
      )}
      <div className="mis-links">
        {sections.map((s, i) => (
          <button key={i} type="button" className="mis-link" onClick={() => onGo(i)} data-mi-go={i}>
            {s.title}
          </button>
        ))}
      </div>
    </aside>
  );
}
