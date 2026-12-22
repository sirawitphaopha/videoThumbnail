/* ข้อความ MediaInfo ทีละหมวด ปุ่ม ⓘ อธิบายเฉพาะบรรทัดที่ไฟล์นี้มี กดชื่อช่องไปคู่มือตรงหัวข้อ (BUGS ข้อ 1038) */
import { useMemo } from "react";
import InfoTip from "../../components/InfoTip";
import type { MiSection } from "../../lib/api/index";
import type { Tip } from "../../lib/codecAdv";
import { askWiki, encoderGroup, findItem, splitSettings, useWiki, type WikiGroup } from "../../lib/miWiki";
import { tip } from "../../lib/tips";

const INTRO: Record<string, Tip> = {
  general: tip("mi.GENERAL"),
  video: tip("mi.VIDEO"),
  audio: tip("mi.AUDIO"),
  text: tip("mi.TEXT"),
  image: tip("mi.IMAGE"),
  menu: tip("mi.MENU"),
};
const OTHER = tip("mi.OTHER");
/** กล่อง ⓘ ของหมวด บรรทัดเรียงตามบนจอ ชื่อซ้ำขึ้นครั้งเดียว */
function tipOf(s: MiSection, groups: WikiGroup[]): Tip {
  const names = [...new Set(s.rows.map(([k]) => k))];
  return {
    ...(INTRO[s.kind] ?? OTHER),
    o: names.flatMap((k): [string, string, string, string][] => {
      const f = findItem(groups, s.kind, k);
      return f ? [[k, f.item.w, "", ""]] : [];
    }),
  };
}

/** กล่อง ⓘ วางในช่วงของค่า ชื่อช่องของหมวดนี้กับของคอลัมน์ข้าง ๆ ยังเห็นครบ (ข้อ 1038.6) */
const valueLane = (btn: HTMLElement) => {
  const sec = btn.closest(".mih")!.parentElement!,
    name = sec.querySelector(".mir > span"),
    page = sec.closest<HTMLElement>("[data-info-page]")!;
  // --mi-top ความสูงแถบชื่อไฟล์ที่ตรึงไว้ (FileInfoPage.tsx)
  const top = page.getBoundingClientRect().top + (parseFloat(page.style.getPropertyValue("--mi-top")) || 12);
  return { top, left: (name ?? btn).getBoundingClientRect().right + 6, right: sec.getBoundingClientRect().right };
};

const tipFor = (s: MiSection, tip?: Tip) =>
  tip && <InfoTip title={s.title} tip={tip} noAbbr wide="fit" lane={valueLane} />;

export default function MiSections({
  sections,
  file,
  onGuide,
  secRef,
}: {
  sections: MiSection[];
  file: string;
  onGuide?: () => void;
  secRef: (i: number, el: HTMLDivElement | null) => void;
}) {
  const groups = useWiki();
  const tips = useMemo(() => (groups ? sections.map((s) => tipOf(s, groups)) : null), [groups, sections]);
  const go = (s: MiSection, k: string, v: string) => {
    if (!groups || !onGuide) return;
    const lib = s.rows.find(([x]) => x === "Writing library")?.[1] ?? "",
      enc = k === "Encoding settings" ? encoderGroup(lib) : null,
      f = findItem(groups, s.kind, k);
    if (!enc && !f) return;
    askWiki({
      group: enc ?? f!.group.id,
      k: enc ? null : k,
      now: enc ? splitSettings(v) : Object.fromEntries(s.rows),
      file,
    });
    onGuide();
  };
  return sections.map((s, i) => (
    <div key={i} ref={(el) => secRef(i, el)}>
      <div className="mih">
        <span>{s.title}</span>
        {tipFor(s, tips?.[i])}
      </div>
      {s.rows.map(([k, v], j) => (
        <div key={j} className="mir">
          <span>
            {onGuide && groups && findItem(groups, s.kind, k) ? (
              <button
                type="button"
                className="mir-k"
                title={`ดู ${k} ในคู่มือ`}
                data-mi-key={k}
                onClick={() => go(s, k, v)}
              >
                {k}
              </button>
            ) : (
              k
            )}
          </span>
          <span>:</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  ));
}
