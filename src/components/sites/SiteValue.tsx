/* ค่าที่เว็บหนึ่งให้มาในช่องหนึ่ง กับคำอธิบายสี ใช้ทั้งตารางรวมและหน้าต่างเทียบ (BUGS ข้อ 987.5) */
import InfoTip from "../InfoTip";
import type { JavMeta } from "../../lib/api";
import { hasValue, siteText, type SiteField } from "../../lib/siteCompare";
import { fmtIsoDate } from "../../lib/format";
import { tip } from "../../lib/tips";

export default function SiteValue({ meta, field }: { meta: JavMeta | undefined; field: SiteField }) {
  if (!meta || !hasValue(meta, field)) return <>—</>;
  if (field === "actresses")
    return (
      <>
        {meta.actresses.map((a, i) => (
          <div key={i}>
            {a.kanji || a.romaji || a.name}
            {a.kana && <div className="yomi">{a.kana}</div>}
            {a.kanji && a.romaji && <div className="yomi">{a.romaji}</div>}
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
