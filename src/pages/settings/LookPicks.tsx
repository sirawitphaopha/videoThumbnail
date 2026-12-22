/* การ์ดเลือกฟอนต์ชื่อโปรแกรม (หัวข้อฟอนต์ BUGS ข้อ 1034) กับชุดไอคอน (หัวข้อโทนสี) (แยกจาก SetCardsShelf.tsx BUGS ข้อ 862) */
import NameWord from "../../components/NameWord";
import FontMark from "./FontMark";
import { Phr } from "../../components/ui";
import { DEFAULT_NAME_FONT, NAME_FONTS, setNameFont, useNameFont, type NameFontId } from "../../lib/nameFont";
import { setIconSet, useIconSet, type IconSet } from "../../lib/iconSet";
import { Folder, Play, Search, Settings, Trash2 } from "lucide-react";
import {
  IbPlayClassic,
  IcShow,
  IbTrashClassic,
  IcFolderClassic,
  IcSearchClassic,
  IcSettingsClassic,
} from "../../components/icons";

/** ปุ่มเปิดหน้าโชว์ฟอนต์ มุมขวาบนของการ์ด (BUGS ข้อ 1036) */
export function LookBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm nflook"
      title={`ดูรายละเอียดของ ${label}`}
      data-fs-open
      onClick={onClick}
    >
      <IcShow size={14} />
      ดูฟอนต์
    </button>
  );
}

/** ฟอนต์ชื่อโปรแกรม Fraunces ตั้งต้น เลือกแบบอื่นได้ (BUGS ข้อ 301 862.3) */
export function NameFontPick({ onShow }: { onShow: (id: NameFontId) => void }) {
  const cur = useNameFont();
  return (
    <div data-namefont>
      <h4 className="imghead">ฟอนต์ชื่อโปรแกรม</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>ใช้กับชื่อ Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อ ตัวหนังสืออื่นทั้งโปรแกรมยังเป็นฟอนต์เดิม</Phr>
      </div>
      <div className="nfcards" role="radiogroup" aria-label="ฟอนต์ชื่อโปรแกรม">
        {NAME_FONTS.map((f) => (
          <div key={f.id} className="nfbox">
            <button
              type="button"
              role="radio"
              aria-checked={cur === f.id}
              className={"nfcard" + (cur === f.id ? " on" : "")}
              data-namefont-pick={f.id}
              onClick={() => setNameFont(f.id)}
            >
              <span className="jfsample">
                <NameWord className="nfword" font={f} text="Medikammer" />
                <NameWord className="nfabc" font={f} text="AaBbCcDdEeFfGg 0123456789" />
                <NameWord className="nfabc" font={f} text="A Wunderkammer of Films" />
              </span>
              <span className="nflabel">
                <FontMark
                  ch={f.id === "sarabun" ? "ก" : f.id === "roboto" ? "R" : "M"}
                  family={f.family}
                  weight={f.weight}
                  vars={f.vars}
                />
                <b>{f.label}</b>
                {f.id === DEFAULT_NAME_FONT && <span className="small">ตั้งต้น</span>}
              </span>
              <span className="small">{f.note}</span>
            </button>
            <LookBtn label={f.label} onClick={() => onShow(f.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** ชุดไอคอนทั้งโปรแกรม Lucide ตั้งต้น ชุดเดิมที่วาดเองเลือกกลับได้ (BUGS ข้อ 608) */
export function IconSetPick() {
  const cur = useIconSet();
  const sets: { id: IconSet; label: string; note: string }[] = [
    { id: "lucide", label: "Lucide", note: "ไอคอนเส้นชุดมาตรฐาน หน้าตาเดียวกันทั้งโปรแกรม" },
    { id: "classic", label: "ชุดเดิม", note: "ไอคอนที่วาดเองตามหน้าต้นแบบของโปรแกรม" },
  ];
  return (
    <div data-iconset>
      <h4 className="imghead">ชุดไอคอน</h4>
      <div className="small" style={{ marginBottom: 8 }}>
        <Phr>เปลี่ยนไอคอนทุกปุ่มทั้งโปรแกรมทันที ขนาดกับสีเท่าเดิม</Phr>
      </div>
      <div className="nfcards" role="radiogroup" aria-label="ชุดไอคอน">
        {sets.map((x) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={cur === x.id}
            className={"nfcard" + (cur === x.id ? " on" : "")}
            data-iconset-pick={x.id}
            onClick={() => setIconSet(x.id)}
          >
            <span className="nfword" style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
              <IconSample set={x.id} />
            </span>
            <span className="nflabel">
              <b>{x.label}</b>
              {x.id === "lucide" && <span className="small">ตั้งต้น</span>}
            </span>
            <span className="small">{x.note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** ตัวอย่างไอคอนห้าตัวของชุดนั้น ไม่ขึ้นกับชุดที่เลือกอยู่ */
function IconSample({ set }: { set: IconSet }) {
  const L = [Folder, Search, Settings, Play, Trash2];
  if (set === "lucide")
    return (
      <>
        {L.map((C, i) => (
          <C key={i} size={20} strokeWidth={2} aria-hidden="true" />
        ))}
      </>
    );
  return (
    <>
      {[IcFolderClassic, IcSearchClassic, IcSettingsClassic, IbPlayClassic, IbTrashClassic].map((C, i) => (
        <C key={i} size={20} />
      ))}
    </>
  );
}
