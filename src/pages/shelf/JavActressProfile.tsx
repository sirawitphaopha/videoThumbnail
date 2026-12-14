/* ประวัตินักแสดงในแผงนักแสดง อายุ ส่วนสูง สัดส่วน คัพ จาก minnano-av (BUGS ข้อ 584.94 พี่กันสั่ง "ทำเลย" ต่อจากข้อ 584.80)
   เว็บที่ดึงเรื่องอยู่ไม่มีค่าพวกนี้ · minnano-av กันบอตด้วย Cloudflare ติดด่านแล้วมีปุ่มเปิดเว็บในหน้าต่างเว็บให้ผ่านด่านครั้งหนึ่ง แล้วกดดึงใหม่ */
import { useEffect, useState } from "react";
import { IbEye, IcDownload, IcExternal } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta } from "../../lib/api";
import { actressIs } from "../../lib/actressAlias";
import { ageOf, fmtActive, fmtBirth, useActressProfiles } from "../../lib/actressProfiles";
import { openProfileReview } from "../../lib/profileReview";


/** ชื่อทุกชื่อของคนนี้ ชื่อญี่ปุ่นก่อน (ค้นแม่นกว่า) แล้วชื่อโรมัน */
function namesOf(name: string, javMap: Record<string, JavMeta>): string[] {
  const kanji: string[] = [], roman: string[] = [];
  for (const m of Object.values(javMap)) for (const a of m.actresses ?? []) {
    if (!actressIs(a, name)) continue;
    const k = a.kanji?.trim(), r = (a.romaji || a.name || "").trim();
    if (k && !kanji.includes(k)) kanji.push(k);
    if (r && !roman.includes(r)) roman.push(r);
  }
  return [...kanji, ...roman, name].filter((x, i, all) => all.indexOf(x) === i);
}

export default function JavActressProfile(p: { name: string; javMap: Record<string, JavMeta> }) {
  const toast = useToast();
  // ประวัติที่บันทึกไว้ อ่านจากตัวกลาง บันทึกจากหน้าต่างตรวจแล้วขึ้นใหม่เอง (BUGS ข้อ 584.123)
  const all = useActressProfiles();
  const prof = all[p.name.trim()] ?? null;
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { setBlocked(false); }, [p.name]);

  const names = namesOf(p.name, p.javMap);
  // ดึงตรงโดน Cloudflare กันทุกครั้ง เปิดหน้าของคนนี้ในหน้าต่างเว็บเลย ไม่ยิงคำขอเปล่าก่อน (BUGS ข้อ 584.128 ข้อ 1)
  // แถบแจ้งหายเองใน 5 วินาที บอกขั้นถัดไป (ข้อ 584.124)
  const fetchNow = () => {
    setBlocked(true);
    openWeb();
    toast({ kind: "info", title: "เปิดหน้าของนักแสดงในหน้าต่างเว็บแล้ว", detail: "รอหน้าโหลดเสร็จ แล้วกด อ่านจากหน้าต่างเว็บ หรือปุ่มอ่านประวัติในแถบบนของหน้าต่างเว็บ", ms: 5000 });
  };
  // ตัวดึงตรงโดน Cloudflare กันแม้มีคุกกี้ (ลองจริง 14 ธ.ค. 2569) อ่านจากหน้าที่เปิดในหน้าต่างเว็บแทน
  // อ่านแล้วขึ้นหน้าต่างให้อ่านและเลือกช่องก่อนบันทึก (BUGS ข้อ 584.123) หน้าต่างอยู่ที่ JavProfileReview.tsx
  const readWeb = () => { setBlocked(false); openProfileReview(p.name); };
  // รูปโปรไฟล์จาก minnano-av เก็บเพิ่มเป็นรูปหนึ่งของคนนี้ ป้ายเว็บ รูปที่ใช้อยู่ไม่เปลี่ยน (BUGS ข้อ 584.103 584.104)
  const takePhoto = async () => {
    if (!prof?.photo) return;
    try {
      const got = (await javApi.actressPhotoFetch(p.name, [prof.photo])).all;
      toast({ kind: got.length ? "ok" : "info", title: got.length ? "เก็บรูปจาก minnano-av แล้ว" : "มีรูปนี้อยู่แล้ว", detail: "ดูได้ที่แถบรูปทั้งหมด" });
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
    } catch (e) {
      toast({ kind: "bad", title: "เก็บรูปไม่สำเร็จ", detail: String(e) });
    }
  };
  const openWeb = () => void javApi.webOpen("minnano", names[0] ?? p.name, "").catch((e) => toast({ kind: "bad", title: "เปิดหน้าต่างเว็บไม่ได้", detail: String(e) }));

  const age = prof ? ageOf(prof.birth) : null;
  const size = prof && (prof.bust || prof.waist || prof.hip) ? `B${prof.bust || "-"} W${prof.waist || "-"} H${prof.hip || "-"}` : "";
  const rows: [string, string][] = prof ? ([
    ["อายุ", age != null ? `${age} ปี (เกิด ${fmtBirth(prof.birth)})` : ""],
    ["ส่วนสูง", prof.height ? `${prof.height} ซม.` : ""],
    ["สัดส่วน", size],
    ["คัพ", prof.cup],
    ["กรุ๊ปเลือด", prof.blood],
    ["บ้านเกิด", prof.hometown],
    ["สังกัด", prof.agency],
    ["ช่วงที่เล่น", prof.active ? fmtActive(prof.active) : ""],
    ["เดบิวต์", prof.debut],
    ["ชื่ออื่น", (prof.aliases ?? []).join(", ")],
  ] as [string, string][]).filter(([, v]) => v) : [];

  return (
    <div className="javact-prof" data-jav-act-prof>
      <div className="javact-photos-h">
        <span>ประวัติ{prof?.kanji ? ` ${prof.kanji}` : ""}</span>
        <span style={{ flex: 1 }} />
        {blocked && (<>
          <button type="button" className="btn btn-ghost btn-sm" title="เปิดหน้าของนักแสดงคนนี้บน minnano-av ในหน้าต่างเว็บ" onClick={openWeb} data-jav-act-prof-web>
            <IcExternal size={13} />เปิดเว็บ
          </button>
          <button type="button" className="btn btn-sm btn-main" title="อ่านประวัติจากหน้า minnano-av ที่เปิดอยู่ในหน้าต่างเว็บ" onClick={readWeb} data-jav-act-prof-read>
            <IbEye size={13} />อ่านจากหน้าต่างเว็บ
          </button>
        </>)}
        <button type="button" className="btn btn-sm btn-ghost"
          title={`เปิดหน้าของคนนี้บน minnano-av ในหน้าต่างเว็บ ค้นด้วย ${names[0] ?? p.name}`} onClick={fetchNow} data-jav-act-prof-fetch>
          <IcDownload size={13} />{prof ? "ดึงใหม่" : "ดึงประวัติ"}
        </button>
      </div>
      {prof ? (
        <div className="javact-prof-grid">
          {rows.map(([k, v]) => <div key={k} className="javact-prof-row"><span>{k}</span><b>{v}</b></div>)}
          {prof.photo && (
            <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: "start", marginTop: 4 }} title="เก็บรูปโปรไฟล์จาก minnano-av เป็นรูปหนึ่งของนักแสดงคนนี้" onClick={() => void takePhoto()} data-jav-act-prof-photo>
              <IcDownload size={13} />เก็บรูปจาก minnano-av
            </button>
          )}
          {!rows.length && <div className="small" style={{ color: "var(--txt3)" }}>หน้าเว็บของคนนี้ยังไม่มีข้อมูลรูปร่าง</div>}
        </div>
      ) : (
        <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่ได้ดึง กดดึงประวัติเพื่อดูอายุ ส่วนสูง สัดส่วน คัพ</div>
      )}
    </div>
  );
}
