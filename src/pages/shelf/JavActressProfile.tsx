/* ประวัตินักแสดงในแผงนักแสดง อายุ ส่วนสูง สัดส่วน คัพ จาก minnano-av (BUGS ข้อ 584.94 พี่กันสั่ง "ทำเลย" ต่อจากข้อ 584.80)
   เว็บที่ดึงเรื่องอยู่ไม่มีค่าพวกนี้ · minnano-av กันบอตด้วย Cloudflare ติดด่านแล้วมีปุ่มเปิดเว็บในหน้าต่างเว็บให้ผ่านด่านครั้งหนึ่ง แล้วกดดึงใหม่ */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { IbTrash, IcClose, IcDownload } from "../../components/icons";
import { useActressProfiles } from "../../lib/actressProfiles";
import type { JavMeta } from "../../lib/api";
import JavActressBox from "./JavActressBox";
import JavMainNames from "./JavMainNames";
import { namesOf, oldNamesOf } from "./profileFields";
import { useActressFetch } from "./useActressFetch";

export default function JavActressProfile(p: { name: string; javMap: Record<string, JavMeta> }) {
  // ประวัติที่บันทึกไว้ อ่านจากตัวกลาง บันทึกจากหน้าต่างตรวจแล้วขึ้นใหม่เอง (BUGS ข้อ 584.123)
  const all = useActressProfiles();
  const prof = all[p.name.trim()] ?? null;
  const want = namesOf(p.name, p.javMap)[0] ?? p.name;
  const { busy, fetchNow, photoTodo, takePhoto, removeProf, said } = useActressFetch(
    p.name,
    want,
    prof,
    oldNamesOf(p.name, p.javMap, want),
  );
  // ลบประวัติที่บันทึกไว้ ถามก่อนลบ รูปไม่แตะ ดึงใหม่ได้ (BUGS ข้อ 584.235 พี่กัน "ขอปุ่มลบข้อมูลได้")
  const [askDel, setAskDel] = useState(false);
  return (
    <div className="javact-prof" data-jav-act-prof>
      <div className="javact-photos-h">
        {/* หัวเขียนแค่ประวัติ ชื่ออยู่ในแถวตัวอ่านแล้ว (BUGS ข้อ 584.226 พี่กัน "งั้นตรงนี้ก็เขียนว่าประวัติเฉยๆ" · เดิมใส่ชื่อตามข้อ 584.214) */}
        <span>ประวัติ</span>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className={"btn btn-sm " + (busy ? "btn-wait jav-scan-btn" : "btn-ghost")}
          title={busy ? "กำลังดึงประวัติ รอให้เสร็จก่อน" : `ดึงประวัติของคนนี้จาก minnano-av ค้นด้วย ${want} ขึ้นให้เลือกก่อนบันทึก`}
          onClick={() => void fetchNow()}
          aria-disabled={busy || undefined}
          data-jav-act-prof-fetch
        >
          <IcDownload size={13} />
          {busy ? "กำลังดึง" : prof ? "ดึงใหม่" : "ดึงประวัติ"}
        </button>
        {prof && (
          <button
            type="button"
            className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            title={busy ? "กำลังดึงประวัติ รอให้เสร็จก่อน" : "ลบประวัติที่บันทึกไว้ของคนนี้ รูปไม่หาย ดึงใหม่ได้"}
            onClick={() => {
              if (!busy) setAskDel(true);
            }}
            data-jav-act-prof-del
          >
            <IbTrash size={13} />
            ลบข้อมูล
          </button>
        )}
      </div>
      {said}
      <Dialog
        open={askDel}
        onClose={() => setAskDel(false)}
        title="ลบประวัติของนักแสดงคนนี้ไหม"
        splitActions
        width={380}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setAskDel(false);
                void removeProf();
              }}
              data-jav-act-prof-del-yes
            >
              <IbTrash size={13} />
              ลบประวัติ
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDel(false)}>
              <IcClose size={12} />
              ยกเลิก
            </button>
          </>
        }
      >
        <div style={{ fontSize: 13.5, textAlign: "left" }}>
          ประวัติที่บันทึกไว้ของ {p.name} จะหายทั้งหมด รูปที่เก็บไว้ไม่หาย กดดึงประวัติเพื่อดึงใหม่ได้
        </div>
      </Dialog>
      {prof ? (
        <div className="javact-prof-grid">
          <JavActressBox name={p.name} prof={prof} />
          {prof.photo && photoTodo && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifySelf: "start", marginTop: 4 }}
              title="เก็บรูปโปรไฟล์จาก minnano-av เป็นรูปหนึ่งของนักแสดงคนนี้"
              onClick={() => void takePhoto()}
              data-jav-act-prof-photo
            >
              <IcDownload size={13} />
              เก็บรูปจาก minnano-av
            </button>
          )}
        </div>
      ) : (
        <div className="small" style={{ color: "var(--txt3)" }}>
          ยังไม่ได้ดึง กดดึงประวัติเพื่อดูอายุ ส่วนสูง สัดส่วน คัพ
        </div>
      )}
      {/* ชื่ออื่นทุกชื่อ แต่ละชื่อตั้งเป็นชื่อหลักได้ (BUGS ข้อ 584.188) */}
      <JavMainNames name={p.name} prof={prof} javMap={p.javMap} />
    </div>
  );
}
