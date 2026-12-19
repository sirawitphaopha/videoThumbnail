/* หน้าต่างของหน้าขอบคุณ ชุดเทคโนโลยี และตัวอ่านไฟล์สัญญา (แยกจาก SetThanks.tsx BUGS ข้อ 726) */
import Dialog from "../../../components/Dialog";
import { IcClose, IcFile } from "../../../components/icons";
import { Phr } from "../../../components/ui";
import { encodeApi } from "../../../lib/api";
import LicenseView from "../LicenseView";
import type { SetOpen } from "../setCtx";
import { TECH_STACK } from "./build";
import { WHITE_ICON, thankImg } from "./images";

/** ชุดเทคโนโลยี แถวละไอคอนกับคำอธิบาย (BUGS ข้อ 236.3.1) */
export function TechDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="menu"
      title="ชุดเทคโนโลยีที่ใช้ทำโปรแกรม"
      width={720}
      actions={
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <IcClose />
          ปิด
        </button>
      }
    >
      <div className="techlist" data-tech-list>
        {TECH_STACK.map(([k, icons, v]) => (
          <div key={k} className="techrow" data-tech-row>
            <span className="techicons">
              {icons.length ? (
                icons.map((n) => (
                  <span key={n} className={"thankicon" + (WHITE_ICON.has(n) ? " white" : "")} title={n}>
                    {thankImg(n) ? <img src={thankImg(n)} alt="" draggable={false} /> : <b>{n[0]}</b>}
                  </span>
                ))
              ) : (
                <span className="thankicon">
                  <b>ก</b>
                </span>
              )}
            </span>
            <span className="techtext">
              <b>{k}</b>
              <span className="small">
                <Phr>{v}</Phr>
              </span>
            </span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/** ไฟล์สัญญาที่เปิดอ่านอยู่ text เป็น null ระหว่างอ่าน (BUGS ข้อ 236.2.1) */
export type LicenseFile = { name: string; text: string | null };
type LicenseProps = { lic: LicenseFile | null; onClose: () => void; toast: SetOpen["toast"] };

/** อ่านไฟล์รวมสัญญาในหน้าต่างของโปรแกรม ปุ่มเปิดใน Notepad ไว้ค้นคำ (BUGS ข้อ 236.2.1) */
export function LicenseDialog({ lic, onClose, toast }: LicenseProps) {
  return (
    <Dialog
      open={lic != null}
      onClose={onClose}
      kind="menu"
      title={lic?.name ?? ""}
      width={1400}
      height="calc(100vh - 80px)"
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            data-lic-notepad
            onClick={() =>
              lic &&
              encodeApi
                .licensesOpen(lic.name)
                .catch((e: unknown) => toast({ kind: "bad", title: "เปิดไฟล์ไม่ได้", detail: String(e) }))
            }
          >
            <IcFile />
            เปิดใน Notepad
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <IcClose />
            ปิด
          </button>
        </>
      }
    >
      {lic?.text == null ? (
        <div className="licskel" data-lic-loading>
          {[90, 70, 84, 60, 78, 66].map((w, i) => (
            <div key={i} className="skel" style={{ width: w + "%", height: 12 }} />
          ))}
        </div>
      ) : (
        <div data-lic-text>
          <LicenseView
            text={lic.text}
            open={(u) => {
              encodeApi
                .licensesLink(u)
                .catch((e: unknown) => toast({ kind: "bad", title: "เปิดหน้าเว็บไม่ได้", detail: String(e) }));
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
