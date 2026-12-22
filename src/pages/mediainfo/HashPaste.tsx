/* ช่องวางค่า hash จากเว็บต้นทาง พร้อมผลเทียบ · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { IcClose, IcPaste } from "../../components/icons";
import ThaiInput from "../../components/ThaiInput";
import { CardIcon, Phr } from "../../components/ui";
import { infoApi } from "../../lib/api/index";
import type { HashState } from "./useHash";

export default function HashPaste({ hash }: { hash: HashState }) {
  const { toast, paste, setPaste, cmp } = hash;
  return (
    <div className="hashpaste">
      {/* ปุ่มวางจากคลิปบอร์ดในช่อง กดแล้วเทียบทันที · มีข้อความแล้วมีปุ่มล้าง (BUGS ข้อ 31) */}
      <ThaiInput
        value={paste}
        onChange={setPaste}
        label="วางค่า hash ที่ได้มาจากเว็บต้นทาง"
        err={!!cmp && !cmp.same}
        placeholder="วางค่า MD5 SHA-1 SHA-256 CRC32 หรือ SHA-512"
        actions={
          <>
            {paste && (
              <button
                type="button"
                className="clr"
                aria-label="ล้างค่าที่วาง"
                title="ล้างค่าที่วาง"
                onClick={() => setPaste("")}
                data-hash-clear
              >
                <IcClose size={14} />
              </button>
            )}
            <button
              type="button"
              className="clr"
              aria-label="วางจากคลิปบอร์ด"
              title="วางจากคลิปบอร์ด"
              data-hash-paste
              onClick={async () => {
                try {
                  const t = (await infoApi.clipboardText()).trim();
                  if (t) setPaste(t);
                  else
                    toast({
                      kind: "warn",
                      ms: 6000,
                      key: "hash-paste",
                      title: "คลิปบอร์ดไม่มีข้อความ",
                      detail: "คัดลอกค่า hash จากเว็บต้นทางก่อน แล้วกดวางอีกครั้ง",
                    });
                } catch (e) {
                  toast({ kind: "bad", title: "วางไม่ได้", detail: String(e) });
                }
              }}
            >
              <IcPaste size={16} />
            </button>
          </>
        }
      />
      {!paste && <div className="hint">วางค่า hash ที่เว็บต้นทางให้มา เพื่อเทียบว่าไฟล์ครบและตรงกับต้นฉบับทุกไบต์</div>}
      {cmp &&
        (cmp.same ? (
          <div className="stat ok">
            <CardIcon kind="done" />
            <div>
              <b>ตรงกับ {cmp.algo} ของไฟล์นี้</b>ไฟล์ครบและเหมือนต้นฉบับทุกไบต์
            </div>
          </div>
        ) : cmp.algo && cmp.diff ? (
          <div className="stat bad">
            <CardIcon kind="bad" />
            <div>
              <b>ไม่ตรงกับ {cmp.algo} ของไฟล์นี้</b>
              <Phr>{`ค่าที่วาง${cmp.diff}  ไฟล์อาจโหลดมาไม่ครบหรือถูกแก้ไข`}</Phr>
            </div>
          </div>
        ) : (
          <div className="hint e">
            {cmp.algo ? `ยังไม่ได้คำนวณ ${cmp.algo} ติ๊กแล้วกดคำนวณใหม่` : "ค่าที่วางไม่ใช่ค่า hash แบบที่รู้จัก"}
          </div>
        ))}
    </div>
  );
}
