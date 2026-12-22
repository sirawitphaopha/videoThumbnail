/* หน้าเว็บที่เก็บไว้ตอนดึง แสดงข้างตารางในหน้าต่างเทียบ (BUGS ข้อ 987.5)
   เว็บที่ส่งมาเป็นหน้าเว็บ ตัดสคริปต์ โฆษณา รูป และลิงก์ออกแล้วแสดงในกรอบที่ปิดทุกอย่าง ไม่ต่อเน็ต
   เว็บที่ส่งมาเป็นรายการข้อมูล แสดงเป็นชื่อช่องกับค่า ลิงก์กดได้ รูปขึ้นเป็นรูป (SiteData.tsx) */
import { useEffect, useMemo, useState } from "react";
import { browserApi, javSiteApi, type SitePage, type SiteRec } from "../../lib/api";
import { sitePageHtml, sitePublicUrl } from "../../lib/sitePage";
import { IcClose, IcExternal } from "../icons";
import SiteData from "./SiteData";
import { Skel } from "../ui";
import { useToast } from "../Toasts";

type Got = { key: string; page?: SitePage; err?: string };

export default function SitePageView(p: { code: string; site: string; rec: SiteRec; onClose: () => void }) {
  const toast = useToast();
  const key = `${p.code}|${p.site}|${p.rec.at}`;
  const [got, setGot] = useState<Got>({ key: "" });
  useEffect(() => {
    let live = true;
    javSiteApi
      .page(p.code, p.site)
      .then((page) => live && setGot({ key, page }))
      .catch((e) => live && setGot({ key, err: String(e) }));
    return () => {
      live = false;
    };
  }, [key, p.code, p.site]);
  const ready = got.key === key;
  const url = sitePublicUrl(p.site, p.code, p.rec);
  return (
    <div className="jcmp-web" data-site-page={p.site} data-ready={ready || undefined}>
      <div className="jcmp-url">
        <b>{p.site}</b>
        <span title={url}>{url.replace(/^https?:\/\//, "")}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="เปิดหน้านี้ในเบราว์เซอร์ของเครื่อง"
          onClick={() =>
            browserApi.openExternal(url).catch((e) => toast({ kind: "bad", title: "เปิดเว็บไม่ได้", detail: String(e) }))
          }
          data-site-external
        >
          <IcExternal size={13} />
          เปิดเว็บจริง
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="กลับเป็นตารางเต็ม"
          aria-label="กลับเป็นตารางเต็ม"
          onClick={p.onClose}
          data-site-page-close
        >
          <IcClose size={14} />
        </button>
      </div>
      {!ready ? (
        <div className="jcmp-page" aria-busy="true">
          {[70, 92, 54, 80, 66].map((w) => (
            <Skel key={w} w={`${w}%`} h={13} />
          ))}
        </div>
      ) : got.page ? (
        <PageBody key={key} text={got.page.text} site={p.site} code={p.code} />
      ) : (
        <div className="jcmp-page jcmp-nopage">{got.err}</div>
      )}
    </div>
  );
}

function PageBody({ text, site, code }: { text: string; site: string; code: string }) {
  const data = useMemo(() => {
    if (!/^\s*[{[]/.test(text)) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }, [text]);
  const html = useMemo(() => (data === null ? sitePageHtml(text, site) : ""), [data, text, site]);
  if (data === null)
    return <iframe className="jcmp-frame" sandbox="" srcDoc={html} title={`หน้าเว็บของ ${site} ที่เก็บไว้`} />;
  return (
    <div className="jcmp-page" data-site-json>
      <SiteData data={data} code={code} />
    </div>
  );
}
