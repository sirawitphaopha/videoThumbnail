/* ค่าที่เว็บหนึ่งให้มาในช่องหนึ่ง กับคำอธิบายสี ใช้ทั้งตารางรวมและหน้าต่างเทียบ (BUGS ข้อ 987.5) */
import InfoTip from "../InfoTip";
import type { Actress, JavMeta } from "../../lib/api";
import { hasKanji } from "../../lib/charCount";
import type { NameTag } from "../../lib/nameTag";
import { hasValue, siteText, type SiteField } from "../../lib/siteCompare";
import { fmtIsoDate } from "../../lib/format";
import { tip } from "../../lib/tips";
import { TagBadge } from "./NameTags";

type Props = {
  meta: JavMeta | undefined;
  field: SiteField;
  /** ป้ายของนักแสดงทีละคน เรียงตาม meta.actresses */
  tags?: (NameTag | null)[];
  /** กดชื่อคันจิเพื่อดูคันจิทีละตัว ไม่ใส่คือกดไม่ได้ (BUGS ข้อ 1037) */
  onKanji?: (a: Actress) => void;
};
export default function SiteValue({ meta, field, tags, onKanji }: Props) {
  if (!meta || !hasValue(meta, field)) return <>—</>;
  if (field === "actresses")
    return (
      <>
        {meta.actresses.map((a, i) => (
          <div key={i}>
            {onKanji && hasKanji(a.kanji) ? (
              <button
                type="button"
                className="kj-open"
                title="ดูคันจิในชื่อนี้ทีละตัว"
                onClick={(e) => {
                  // ช่องข้างหลังกดแล้วคือเลือกใช้ค่าของเว็บ ไม่ให้โดนไปด้วย
                  e.stopPropagation();
                  onKanji(a);
                }}
                // กันเฉพาะปุ่มที่แปลว่ากด ปล่อย Esc ให้ปิดหน้าต่างได้
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.stopPropagation()}
                data-kj-open={a.kanji}
              >
                {a.kanji}
              </button>
            ) : (
              a.kanji || a.romaji || a.name
            )}
            {a.kana && <div className="yomi">{a.kana}</div>}
            {a.kanji && a.romaji && <div className="yomi">{a.romaji}</div>}
            {tags?.[i] && (
              <div>
                <TagBadge tag={tags[i]} />
              </div>
            )}
          </div>
        ))}
      </>
    );
  const v = siteText(meta, field);
  if (field === "release") return <>{fmtIsoDate(v)}</>;
  if (field === "runtime") return <>{v} นาที</>;
  return (
    <div className="clamp" title={v}>
      {v}
    </div>
  );
}

export function SiteLegend({ overview = false }: { overview?: boolean }) {
  return (
    <div className="jcmp-leg" data-site-legend>
      {overview ? (
        <span>
          <i className="k-same" />
          ทุกเว็บตรงกัน
        </span>
      ) : (
        <span>
          <i className="k-use" />
          ใช้อยู่
        </span>
      )}
      <span>
        <i className="k-diff" />
        {overview ? "มีเว็บที่ให้ไม่ตรงกัน" : "ไม่ตรงกับที่ใช้อยู่"}
      </span>
      <span>
        <i className="k-none" />
        ไม่มีข้อมูล
      </span>
      {overview && <span>ชื่อในช่องคือเว็บที่ใช้อยู่</span>}
      <InfoTip title="สีในตารางเทียบข้อมูล" tip={tip("SiteLegend.colors")} />
    </div>
  );
}
