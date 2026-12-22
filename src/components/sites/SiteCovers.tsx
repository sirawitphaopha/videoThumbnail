/* แถวปกในหน้าต่างเทียบข้อมูล รูปของทุกเว็บแม้เป็นรูปเดียวกัน พร้อมค่าเทียบกับปกที่ใช้อยู่ (BUGS ข้อ 998.1)
   กดรูปดูเต็มจอ เลื่อนซ้ายขวาดูของเว็บถัดไป (BUGS ข้อ 998.2) */
import { useState } from "react";
import { createPortal } from "react-dom";
import ImagesViewer, { type ImagesView } from "../ImagesViewer";
import type { CompareImg } from "../ImageCompare";
import { Skel } from "../ui";
import { thumbUrl } from "../../lib/api";
import { VERDICT, alikePct, bitsApart, fileInfo } from "../../lib/imgText";
import type { SiteRow } from "../../lib/siteCompare";
import { useSiteCovers, type SiteCover } from "./useSiteCovers";

type Dim = { w: number; h: number };

export default function SiteCovers({ row, sites }: { row: SiteRow; sites: string[] }) {
  const { coverOf, baseSite, inUse } = useSiteCovers(row, sites);
  const [dims, setDims] = useState<Record<string, Dim>>({});
  const [view, setView] = useState<ImagesView>(null);
  const main = inUse ? "ใช้อยู่" : "ใบที่ใช้เทียบ";
  /** ป้ายผลเทียบ กับคำเต็มตอนชี้ */
  const nearOf = (c: SiteCover): { text: string; full: string; look: string } | null => {
    if (!c.near) return null;
    if (c.near === "base") return { text: main, full: `ปกของเว็บอื่นเทียบกับใบนี้ (${baseSite})`, look: "code" };
    if (c.near === "file") return { text: "ไฟล์เดียวกัน", full: `ลิงก์เดียวกับ ${baseSite} เป็นไฟล์เดียวกัน`, look: "ok" };
    const { verdict } = c.near;
    return {
      text: `${VERDICT[verdict]} ${alikePct(c.near)}%`,
      full: `ต่างจากปกของ ${baseSite} ${bitsApart(c.near)} จาก 64 บิต (${VERDICT[verdict]})`,
      look: verdict === "same" ? "ok" : verdict === "near" ? "warn" : "bad",
    };
  };
  const covers = sites.map((s) => ({ s, c: coverOf(s) }));
  const ready = covers.filter((x): x is { s: string; c: SiteCover & { path: string } } => !!x.c?.path);
  const open = (site: string) => {
    const imgs: CompareImg[] = ready.map(({ s, c }) => {
      const d = dims[s];
      const near = nearOf(c);
      return {
        label: [s, d && `${d.w} × ${d.h}`, near?.text].filter(Boolean).join("  "),
        src: thumbUrl(c.path) ?? "",
        info: { ...fileInfo(c.path), note: [`ได้จาก ${s}`, near?.full, c.url].filter(Boolean).join("\n") },
      };
    });
    setView({ imgs, i: ready.findIndex((x) => x.s === site) });
  };
  return (
    <tr className="covrow">
      <td className="f">ปก</td>
      {covers.map(({ s, c }) => {
        if (!c)
          return (
            <td key={s} className="none" data-site-cover={s}>
              —
            </td>
          );
        const d = dims[s];
        const near = nearOf(c);
        return (
          <td key={s} className="cov" data-site-cover={s}>
            <div className="covbox">
              {c.path ? (
                <button
                  type="button"
                  className="jcmp-cov"
                  title={`ดูปกจาก ${s} เต็มจอ`}
                  aria-label={`ดูปกจาก ${s} เต็มจอ`}
                  onClick={() => open(s)}
                  data-site-cover-open={s}
                >
                  <img
                    src={thumbUrl(c.path) ?? ""}
                    alt=""
                    draggable={false}
                    onLoad={(e) => {
                      const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                      setDims((x) => ({ ...x, [s]: { w, h } }));
                    }}
                  />
                </button>
              ) : c.err ? (
                <div className="jcmp-cov bad" title={c.err}>
                  โหลดรูปไม่ได้
                </div>
              ) : (
                <div className="jcmp-cov" aria-busy="true">
                  <Skel w="100%" h={0} />
                </div>
              )}
              <div className="covt">
                {near && (
                  <span className={"javpill " + near.look} title={near.full} data-site-near={s}>
                    {near.text}
                  </span>
                )}
                {d && (
                  <span className="yomi">
                    {d.w} × {d.h}
                  </span>
                )}
              </div>
            </div>
          </td>
        );
      })}
      {/* ตัวดูรูปอยู่นอกตาราง ปุ่มสลับด้านบนเป็นชิ้นแยกจากตัวรูป วางในแถวแล้วไม่ขึ้น */}
      {view && createPortal(<ImagesViewer view={view} onChange={setView} />, document.body)}
    </tr>
  );
}
