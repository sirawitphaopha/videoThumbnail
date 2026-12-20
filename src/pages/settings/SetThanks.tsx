/* หัวข้อขอบคุณ รายชื่อกับการ์ดอยู่โฟลเดอร์ thanks/ (แยกจาก SettingsPage.tsx BUGS ข้อ 155 ขั้น 8 · แบ่งต่อ BUGS ข้อ 726) */
import { useState } from "react";
import InfoTip from "../../components/InfoTip";
import { IcFile, IcFolder, IcSettings } from "../../components/icons";
import { encodeApi } from "../../lib/api";
import SecCard from "./SecCard";
import VersionHistory from "./VersionHistory";
import type { SetOpen } from "./setCtx";
import { LICENSE_TIP, THANKS } from "./thanks";
import ThankCard from "./thanks/ThankCard";
import { LicenseDialog, TechDialog, type LicenseFile } from "./thanks/ThanksDialogs";
import { VERSION_HISTORY } from "./thanks/versions";

export default function SetThanks({ pg }: { pg: SetOpen }) {
  const { sec, toast } = pg;
  const [tech, setTech] = useState(false);
  const [lic, setLic] = useState<LicenseFile | null>(null);
  const openLink = (u: string) => {
    encodeApi.thanksOpen(u).catch((e: unknown) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) }));
  };
  const openFile = (f: string) => {
    if (!f) {
      encodeApi
        .licensesOpen(f)
        .catch((e: unknown) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
      return;
    }
    setLic({ name: f, text: null });
    encodeApi
      .licensesRead(f)
      .then((text) => setLic((p) => (p?.name === f ? { name: f, text } : p)))
      .catch((e: unknown) => {
        setLic(null);
        toast({ kind: "bad", title: "อ่านไฟล์สัญญาไม่ได้", detail: String(e) });
      });
  };
  return (
    <>
      {/* ---------- ขอบคุณ ---------- */}
      <SecCard id="thanks" sec={sec}>
        <h3>ขอบคุณ</h3>
        <div className="small thanksintro">
          Medikammer พัฒนาขึ้นได้ด้วยผลงานของโครงการและผู้พัฒนาต่อไปนี้ ขอขอบคุณทุกท่าน
          <button type="button" className="btn btn-ghost btn-sm" data-tech-open onClick={() => setTech(true)}>
            <IcSettings />
            ชุดเทคโนโลยีที่ใช้ทำโปรแกรม
          </button>
          <span className="thanksnote" data-license-note>
            สัญญาอนุญาตแต่ละแบบหมายถึงอะไร <InfoTip title="สัญญาอนุญาตแต่ละแบบ" tip={LICENSE_TIP} noAbbr wide />
          </span>
        </div>
        {THANKS.map((g) => (
          <div key={g.title} data-thanks-group>
            <h4 className="imghead">{g.title}</h4>
            <div className="small" style={{ marginBottom: 4 }}>
              {g.note}
            </div>
            {/* ปุ่มเปิดไฟล์สัญญาเต็ม (BUGS ข้อ 236.2) "" คือเปิดทั้งโฟลเดอร์ licenses */}
            {g.files && (
              <div className="thanksfiles">
                {g.files.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    data-license-open={f}
                    onClick={() => openFile(f)}
                  >
                    {f ? (
                      <>
                        <IcFile />
                        {f}
                      </>
                    ) : (
                      <>
                        <IcFolder />
                        เปิดโฟลเดอร์ licenses
                      </>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="thanksgrid">
              {g.rows.map((r) => (
                <ThankCard key={r.name} r={r} openFile={openFile} openLink={openLink} />
              ))}
            </div>
          </div>
        ))}
        <div data-thanks-history>
          <VersionHistory
            title="ประวัติรุ่นของเครื่องมือ"
            note="เครื่องมือที่แนบมาและของที่ใช้สร้างโปรแกรมเปลี่ยนรุ่นเมื่อไหร่ เรียงจากครั้งล่าสุดลงไป"
            rows={VERSION_HISTORY}
          />
        </div>
      </SecCard>

      <TechDialog open={tech} onClose={() => setTech(false)} />
      <LicenseDialog lic={lic} onClose={() => setLic(null)} toast={toast} />
    </>
  );
}
