/* การ์ดเตือนบนหัวชั้นวาง ทำต่อคู่ที่ค้าง ไดรฟ์ใกล้เต็ม กำลังอ่านโฟลเดอร์ โฟลเดอร์หาไม่เจอ กับป้ายไดรฟ์ใกล้เต็มจาง ๆ ที่แถบล่าง
   แยกจาก ShelfPage.tsx ตอนก้อน ShelfPage ยาวเกิน 200 บรรทัดระหว่างเพิ่มตัวเรียงตามวันออกกับกรองปี (BUGS ข้อ 471.6) ย้ายมาทั้งก้อน หน้าตากับ data-* เดิมทุกตัว */
import { useState } from "react";
import type { Page } from "../../components/Sidebar";
import { CardIcon, Phr } from "../../components/ui";
import { IbNext, IcClock, IcFolder, IcRefresh, IcSettings } from "../../components/icons";
import { setLinkJob } from "../../lib/linkJob";
import { useToast } from "../../components/Toasts";
import { driveApi, type DriveSpace } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { driveName, freePct, isLow, requestSettingsSec, sizeNb, useDriveSpace } from "../../lib/drives";

/** ไดรฟ์ที่กดไว้ทีหลังในคำเตือนไดรฟ์ใกล้เต็ม จำจนปิดโปรแกรม (BUGS ข้อ 88) */
const driveLater = new Set<string>();

export type LowDrives = {
  lowDrives: DriveSpace[];
  lowLater: DriveSpace[];
  later: () => void;
  unlater: () => void;
  openDrive: (root: string) => void;
};

/** ไดรฟ์ใกล้เต็ม (BUGS ข้อ 88 ③) · ที่กดไว้ทีหลังจำไว้จนปิดโปรแกรม */
export function useLowDrives(): LowDrives {
  const toast = useToast();
  const drives = useDriveSpace();
  const [, setLaterN] = useState(0);
  const lowAll = (drives.list ?? []).filter(isLow);
  const lowDrives = lowAll.filter((d) => !driveLater.has(d.root));
  /** ไดรฟ์ที่กดไว้ทีหลังแล้วยังใกล้เต็มอยู่ ขึ้นป้ายจาง ๆ ที่แถบล่าง กดแล้วการ์ดเตือนกลับมา (พี่กันเสนอ 13 พ.ย. 2569 "เตือนจางๆข้างล่างดีมั้ย" หลังถามว่ากดไว้ทีหลังแล้วจะเตือนอีกตอนไหน) */
  const lowLater = lowAll.filter((d) => driveLater.has(d.root));
  const later = () => {
    lowDrives.forEach((d) => driveLater.add(d.root));
    setLaterN((n) => n + 1);
  };
  const unlater = () => {
    lowLater.forEach((d) => driveLater.delete(d.root));
    setLaterN((n) => n + 1);
  };
  const openDrive = (root: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry ไว้ จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ · ตัวจริงไม่มีทางนี้
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) {
      (w.__openDryLog ??= []).push(root);
      return;
    }
    driveApi.open(root).catch((e) => toast({ kind: "bad", title: `เปิด${driveName(root)}ไม่ได้`, detail: String(e) }));
  };
  return { lowDrives, lowLater, later, unlater, openDrive };
}

/** ป้ายจาง ๆ ที่แถบล่าง ไดรฟ์ที่กดไว้ทีหลังแล้วยังใกล้เต็ม กดแล้วการ์ดเตือนกลับมาและเลื่อนขึ้นบนสุด */
export function LowDriveChip({ low, onShow }: { low: LowDrives; onShow: () => void }) {
  const { lowLater } = low;
  if (lowLater.length === 0) return null;
  return (
    <button
      type="button"
      className="drivechip"
      title={`${lowLater.map((d) => `${driveName(d.root)} ว่าง ${fmtSize(d.free)} จาก ${fmtSize(d.total)}`).join(" และ ")} กดเพื่อดูคำเตือนอีกครั้ง`}
      data-drive-low-chip
      onClick={() => {
        low.unlater();
        onShow();
      }}
    >
      <CardIcon kind="warn" />
      {lowLater.map((d) => `${driveName(d.root)} เหลือ ${freePct(d)}`).join(" และ ")}
    </button>
  );
}

type Props = {
  resume: number;
  low: LowDrives;
  scanning: boolean;
  progress: { done: number; total: number } | null | undefined;
  /** กำลังอ่านโฟลเดอร์ไหน here ของคลังที่เปิดอยู่ */
  reading: { here: boolean; root: string } | null;
  adult: boolean;
  missingFolders: { path: string }[];
  scan: () => void;
  onPage: (p: Page) => void;
};

export default function ShelfNotices({
  resume,
  low,
  scanning,
  progress,
  reading,
  adult,
  missingFolders,
  scan,
  onPage,
}: Props) {
  return (
    <>
      {resume > 0 && (
        <div className="stat info" style={{ margin: "0 0 12px" }} data-link-resume>
          <CardIcon kind="info" />
          <div style={{ flex: 1 }}>
            <b>
              ทำต่อ <span className="nw">{resume} คู่</span>ที่ค้างไว้
            </b>
            <Phr>จับคู่รูปปกไว้แล้วแต่ยังไม่ได้ยืนยัน โปรแกรมจำไว้ให้ ปกยังไม่ขึ้นชั้นวาง</Phr>
            <div className="minirow">
              <button
                type="button"
                className="btn btn-main btn-sm"
                data-link-resume-go
                onClick={() => {
                  setLinkJob({ view: "table" });
                  onPage("link");
                }}
              >
                <IbNext size={15} />
                ทำต่อ
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                data-link-resume-later
                onClick={() => setLinkJob({ resume: false })}
              >
                <IcClock size={15} />
                ไว้ทีหลัง
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ไดรฟ์ที่เหลือไม่ถึง 10% (BUGS ข้อ 88 ③ พี่กันสั่ง "ถ้าเนื้อที่เหลือ 10% ไปเตือนที่หน้าชั้นวาง หาที่ใส่ให้ที") · วางที่เดียวกับการ์ดทำต่อ ซึ่งเป็นที่ชั้นวางใช้บอกเรื่องที่ต้องทำ (แคลร์เลือก)
          กดไว้ทีหลังแล้วหายจนปิดโปรแกรม ถ้าไดรฟ์อื่นใกล้เต็มเพิ่มจะขึ้นใหม่ */}
      {low.lowDrives.length > 0 && (
        <div className="stat warn" style={{ margin: "0 0 12px" }} data-drive-low-shelf>
          <CardIcon kind="warn" />
          <div style={{ flex: 1 }}>
            <b>{low.lowDrives.map((d) => `${driveName(d.root)} เหลือที่ว่าง ${freePct(d)}`).join(" และ ")}</b>
            <Phr>{`${low.lowDrives.map((d) => `${driveName(d.root)} ว่าง ${sizeNb(fmtSize(d.free))} จาก ${sizeNb(fmtSize(d.total))}`).join(" และ ")}  ถ้าไดรฟ์เต็ม การใส่โปสเตอร์ รวมไฟล์ แปลงเสียง${low.lowDrives.some((d) => d.app) ? " และการบันทึกค่าตั้ง" : ""}จะทำไม่สำเร็จ`}</Phr>
            <div className="minirow">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                data-drive-low-go
                onClick={() => {
                  requestSettingsSec("folders");
                  onPage("settings");
                }}
              >
                <IcSettings size={15} />
                ดูความจุไดรฟ์
              </button>
              {/* ปุ่มที่สาม เปิดไดรฟ์ใน Explorer ไปลบหรือย้ายไฟล์ได้ทันที ไดรฟ์ละปุ่ม (พี่กันสั่ง 13 พ.ย. 2569 "ให้กดเเล้วเปิดโฟลเด้อไดรฟื C เลย" · "เพิ่มปุ่มที่สาม") */}
              {low.lowDrives.map((d) => (
                <button
                  key={d.root}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  data-drive-low-open={d.root}
                  onClick={() => low.openDrive(d.root)}
                >
                  <IcFolder size={15} />
                  เปิด{driveName(d.root)}
                </button>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" data-drive-low-later onClick={low.later}>
                <IcClock size={15} />
                ไว้ทีหลัง
              </button>
            </div>
          </div>
        </div>
      )}
      {scanning && (
        <div className="hint" style={{ marginTop: 2 }}>
          {!reading
            ? "กำลังอ่านโฟลเดอร์หนัง"
            : reading.here
              ? `กำลังอ่าน ${reading.root} ปกจะขึ้นทีละเรื่องเมื่ออ่านเสร็จ`
              : `กำลังอ่าน${adult ? "ชั้นวางหนัง" : "คลังหนังผู้ใหญ่"}`}
          {progress && progress.total > 0 && (
            <>
              {" "}
              อ่านแล้ว{" "}
              <span className="nw">
                {progress.done} จาก {progress.total} เรื่อง
              </span>
            </>
          )}
        </div>
      )}
      {missingFolders.map((f) => (
        <div key={f.path} className="stat bad" style={{ margin: "10px 0 14px" }} data-folder-missing>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>หาโฟลเดอร์ {f.path} ไม่เจอ</b>
            <div>
              <Phr>ไดรฟ์อาจถอดออกอยู่ หนังในโฟลเดอร์นี้ยังอยู่บนชั้นแบบจาง ๆ แต่เปิดเล่นไม่ได้จนกว่าจะเสียบไดรฟ์</Phr>
            </div>
            <div className="minirow">
              <button type="button" className="btn btn-ghost btn-sm" onClick={scan}>
                <IcRefresh size={15} />
                ลองใหม่
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPage("settings")}>
                <IcSettings size={15} />
                ไปตั้งค่าโฟลเดอร์
              </button>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
