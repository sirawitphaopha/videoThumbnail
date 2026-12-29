/* หัวการ์ดข้อมูลหนังผู้ใหญ่ รหัส เว็บที่มา วันวางขาย ชื่อเรื่อง (แยกจาก JavParts.tsx)
   กดแล้วเปิดหน้าต่างเทียบทุกเว็บ เลือกได้ว่าช่องไหนเอาจากเว็บไหน (BUGS ข้อ 1042 พี่กัน "กดเเล้วขึ้น popup เทียบสี่ห้าเว้บ") */
import JavCode from "../../components/JavCode";
import { IbPencil, IbTable } from "../../components/icons";
import type { JavMeta, Movie } from "../../lib/api";
import { SamplePill } from "./javSample";

const HINT = "เทียบข้อมูลจากทุกเว็บ แล้วเลือกว่าช่องไหนใช้ของเว็บไหน";

type Props = { m: Movie; meta: JavMeta | undefined; onEdit: () => void; onSites: (code: string) => void };
export default function JavInfoHead({ m, meta, onEdit, onSites }: Props) {
  const code = meta?.code.trim().toUpperCase() ?? "";
  // ยังไม่มีรหัส ไม่มีอะไรให้เทียบ แสดงเฉย ๆ
  const area = (key: string, body: React.ReactNode) =>
    code ? (
      <button
        type="button"
        className="javcard-open"
        title={HINT}
        onClick={() => onSites(code)}
        data-jav-open-sites={key}
      >
        {body}
      </button>
    ) : (
      <div>{body}</div>
    );
  return (
    <>
      <div className="javcard-head">
        {area(
          "code",
          <>
            <span className="javcard-codes">
              <span className="javpill code">{meta?.code ? <JavCode>{meta.code}</JavCode> : "ยังไม่มีรหัส"}</span>
              {meta?.source ? (
                <span className="javpill ok">
                  {meta.source}
                  {code && <IbTable size={11} />}
                </span>
              ) : (
                <span className="javpill warn">ยังไม่ดึง</span>
              )}
              <SamplePill m={m} />
            </span>
            {meta?.releaseDate && (
              <span className="javcard-date">
                วางขาย <span className="nw">{meta.releaseDate}</span>
              </span>
            )}
          </>,
        )}
        <button type="button" className="btn btn-ghost btn-sm javcard-edit" onClick={onEdit}>
          <IbPencil size={13} />
          แก้ข้อมูล
        </button>
      </div>
      {(meta?.titleOrig || meta?.titleEn) &&
        area(
          "title",
          <>
            {meta.titleOrig && <span className="javcard-ttl">{meta.titleOrig}</span>}
            {meta.titleEn && meta.titleEn !== meta.titleOrig && (
              <span className="small javcard-en">{meta.titleEn}</span>
            )}
          </>,
        )}
      {!meta && <div className="small javcard-none">ยังไม่มีข้อมูลเรื่องนี้ กดแก้ข้อมูลหรืออ่านจากไฟล์ .nfo</div>}
    </>
  );
}
