/* แถบรูปทุกรูปของนักแสดงในแผงข้อมูลนักแสดง กดรูปเล็กเพื่อใช้รูปนั้น กดกากบาทลบ ปุ่มดึงรูปจากเว็บ
   (BUGS ข้อ 584.50 พี่กัน "ถ้าผู้ใช้เปลี่ยนรูปนักแสดง รูปนั้นจะไม่โดนดึงรูปมาทับ แต่ก็สามารถเปลี่ยนรูปไปมาได้ และรูปนักแสดงสามารถเพิ่มกี่รูปก็ได้ สามารถเปลี่ยนตอนไหนก็ได้")
   รูปเก็บเป็นไฟล์ในเครื่อง (actress_photos.rs) รูปที่ใช้อยู่เก็บในค่าตั้ง javActressPhotos */
import { useCallback, useEffect, useMemo, useState } from "react";
import { IbTrash, IcClose, IcDownload } from "../../components/icons";
import { useSay } from "../../components/Say";
import { javApi, thumbUrl, type JavMeta } from "../../lib/api";
import { isWebPhoto, photoUrlsOf, siteOfPhoto } from "../../lib/actressPhotos";
import { useActressProfiles } from "../../lib/actressProfiles";
import JavActressPhotoDialog from "./JavActressPhotoDialog";
import Dialog from "../../components/Dialog";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

/** tools = ปุ่มรูปของแผง (ใส่รูปเอง ครอปจากปก) ขึ้นแถวเดียวกับปุ่มดึงรูปและเลิกใช้รูป ใต้รูปใหญ่ (BUGS ข้อ 584.220 พี่กัน "เอาตัวนี้ไปใส่ใต้รูปให้หมด") */
export default function JavActressPhotos(p: {
  name: string;
  javMap: Record<string, JavMeta>;
  tools?: React.ReactNode;
}) {
  const { settings, update } = useSettings();
  const { say, said } = useSay();
  const photos = settings?.javActressPhotos ?? {};
  const chosen = getActressPhoto(photos, p.name) ?? null;
  const [all, setAll] = useState<string[]>([]);
  // ดึงรูปผ่านหน้าต่างเลือก (BUGS ข้อ 584.53)
  const [dlg, setDlg] = useState(false);
  const urls = photoUrlsOf(p.name, p.javMap);
  // ลิงก์ที่รู้จักทั้งหมด จากข้อมูลเรื่องกับรูปประวัติ minnano-av ไว้จับคู่หาเว็บของรูป
  const profPhoto = useActressProfiles()[p.name.trim()]?.photo;
  const knownUrls = profPhoto ? [...urls, profPhoto] : urls;

  const reload = useCallback(() => {
    void javApi
      .actressPhotoList(p.name)
      .then(setAll)
      .catch(() => setAll([]));
  }, [p.name]);
  // รูปที่เลือกเปลี่ยน (ครอปเองหรือใส่รูปใหม่) โหลดรายชื่อใหม่ รูปใหม่ขึ้นในแถบ
  useEffect(() => {
    reload();
  }, [reload, chosen]);
  // ส่วนประวัติเก็บรูปจาก minnano-av แล้วแถบรูปโหลดใหม่ (BUGS ข้อ 584.104)
  useEffect(() => {
    const on = () => reload();
    window.addEventListener("jav-actress-photos-changed", on);
    return () => window.removeEventListener("jav-actress-photos-changed", on);
  }, [reload]);
  // รูปที่ใช้อยู่ขึ้นก่อนเสมอ แม้เป็นไฟล์นอกโฟลเดอร์รูปนักแสดง (รูปรุ่นเก่า)
  const list = chosen && !all.includes(chosen) ? [chosen, ...all] : all;

  const choose = (path: string) => void update({ javActressPhotos: withActressPhoto(photos, p.name, path) });
  // ถามก่อนลบทุกครั้ง กันเผลอกด ไฟล์ย้ายลงถังขยะของ Windows (BUGS ข้อ 584.92)
  const [ask, setAsk] = useState<string | null>(null);
  const remove = async (path: string) => {
    try {
      if (all.includes(path)) await javApi.actressPhotoRemove(path);
      // ลบรูปที่ใช้อยู่ ใช้รูปถัดไปแทน ไม่มีรูปเหลือก็ไม่มีรูป
      if (path === chosen) {
        const next = list.find((x) => x !== path) ?? null;
        await update({ javActressPhotos: withActressPhoto(photos, p.name, next) });
      }
      reload();
    } catch (e) {
      say({ kind: "bad", title: "ลบรูปไม่สำเร็จ", detail: String(e) });
    }
  };

  const why = !urls.length ? "ข้อมูลเรื่องของนักแสดงคนนี้ไม่มีลิงก์รูป ดึงข้อมูลเรื่องจากรหัสก่อน" : undefined;
  // เลิกใช้รูปที่เลือกไว้ ไฟล์รูปยังอยู่ในแถบ (ย้ายจากแถวปุ่มใต้ชื่อ BUGS ข้อ 584.91 พี่กัน "เอาไปไว้ข้างๆปุ่ม ดึงรูแจากเว็บดีไหม ใต้รูป")
  const unuse = () => void update({ javActressPhotos: withActressPhoto(photos, p.name, null) });
  return (
    <div className="javact-photos" data-jav-act-photos>
      {said}
      {/* ปุ่มรูปทุกปุ่มแถวเดียวใต้รูปใหญ่ หัวรูปทั้งหมดอยู่บรรทัดของตัวเองเหนือรูปเล็ก (BUGS ข้อ 584.220) */}
      <div className="javact-photo-tools" data-jav-act-photo-tools>
        {p.tools}
        {/* ปุ่มดึงแบบปุ่มดึงข้อมูลจากรหัส ไอคอนลูกศรลง */}
        <button
          type="button"
          className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!why || undefined}
          title={why ?? `ดึงรูปจากเว็บ ${urls.length} ลิงก์ รูปที่ใช้อยู่ไม่เปลี่ยน`}
          onClick={() => {
            if (!why) setDlg(true);
          }}
          data-jav-act-fetch
        >
          <IcDownload size={13} />
          ดึงรูปจากเว็บ
        </button>
        {chosen && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="เลิกใช้รูปที่เลือกไว้ การ์ดกลับเป็นไม่มีรูป ไฟล์รูปยังอยู่ในแถบ"
            aria-label="เลิกใช้รูปที่เลือกไว้"
            onClick={unuse}
            data-jav-act-unuse
          >
            <IbTrash size={13} />
          </button>
        )}
      </div>
      <div className="javact-photos-h">
        <span>รูปทั้งหมด ({list.length})</span>
      </div>
      {list.length > 0 && (
        <div className="javact-photos-list">
          {list.map((path) => (
            <span
              key={path}
              className={"javact-photo-item" + (path === chosen ? " on" : "")}
              data-jav-act-photo={path === chosen ? "on" : "off"}
            >
              <button
                type="button"
                className="javact-photo-pick"
                title={path === chosen ? "รูปที่ใช้อยู่" : "ใช้รูปนี้"}
                aria-pressed={path === chosen}
                onClick={() => choose(path)}
              >
                <img src={thumbUrl(path) ?? ""} alt="" draggable={false} />
              </button>
              {/* ป้ายบอกที่มาของรูป ดึงจากเว็บหรือครอปหรือใส่เอง ดูจากชื่อไฟล์ อยู่ใต้รูปไม่บังรูป (BUGS ข้อ 584.86 584.87) */}
              {/* ชี้ป้ายเว็บบอกว่ามาจากเว็บไหน (BUGS ข้อ 584.223) */}
              <span
                className={"javact-photo-src" + (isWebPhoto(path) ? "" : " own")}
                data-jav-act-photo-src={isWebPhoto(path) ? "web" : "own"}
                title={
                  isWebPhoto(path)
                    ? siteOfPhoto(path, knownUrls)
                      ? `รูปจาก ${siteOfPhoto(path, knownUrls)}`
                      : "รูปจากเว็บ ไม่รู้ว่าเว็บไหน ลิงก์ไม่อยู่ในข้อมูลเรื่องแล้ว"
                    : "รูปที่ครอปหรือใส่เอง"
                }
              >
                {isWebPhoto(path) ? "เว็บ" : "ครอป"}
              </span>
              <button
                type="button"
                className="javact-photo-x"
                title="ลบรูปนี้ ถามก่อนลบ ไฟล์ย้ายลงถังขยะ"
                aria-label="ลบรูปนี้"
                onClick={() => setAsk(path)}
                data-jav-act-photo-x
              >
                <IcClose size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
      <Dialog
        open={!!ask}
        onClose={() => setAsk(null)}
        title="ลบรูปนักแสดงรูปนี้ไหม"
        splitActions
        width={360}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                const x = ask;
                setAsk(null);
                if (x) void remove(x);
              }}
              data-jav-act-photo-del-yes
            >
              <IbTrash size={14} />
              ลบรูป
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>
              <IcClose size={12} />
              ยกเลิก
            </button>
          </>
        }
      >
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }} data-jav-act-photo-del>
          {ask && (
            <img src={thumbUrl(ask) ?? ""} alt="" style={{ width: 72, height: 96, objectFit: "cover", flex: "none" }} />
          )}
          {/* ข้อความสั้นจัดชิดซ้าย ตัดบรรทัดตามวลี ไม่กระจายตัวอักษร (BUGS ข้อ 584.96 · เดิมกระจายแบบไทยยืดบรรทัดแรกจนห่าง) */}
          <div style={{ fontSize: 13.5, lineHeight: 1.65, textAlign: "left" }} data-jav-act-photo-del-txt>
            <div>ไฟล์รูปจะย้ายไปถังขยะของ Windows</div>
            <div>กู้คืนได้จากถังขยะ</div>
            {ask === chosen && <div style={{ marginTop: 6 }}>รูปนี้เป็นรูปที่ใช้อยู่ ลบแล้วจะใช้รูปถัดไปแทน</div>}
          </div>
        </div>
      </Dialog>
      {dlg && (
        <JavActressPhotoDialog
          names={[p.name]}
          javMap={p.javMap}
          onClose={() => {
            setDlg(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** ปุ่มดึงรูปนักแสดงทุกคนบนหน้านักแสดง แบบปุ่มดึงข้อมูลจากรหัส เลขบนปุ่มนับทุกคนที่ยังไม่มีรูป รวมคนที่ไม่มีลิงก์ซึ่งต้องใส่รูปเอง
 *  ตรงกับตัวกรอง ยังไม่มีรูป ในหน้าต่าง (BUGS ข้อ 584.79 พี่กันเคาะแบบนับทุกคน)
 *  ดึงเฉพาะคนที่ยังไม่มีรูป คนที่มีรูปอยู่แล้วกดดึงในแผงของคนนั้นเอง รูปที่เลือกไว้ไม่โดนทับ (BUGS ข้อ 584.50) */
export function FetchAllPhotos(p: { names: string[]; javMap: Record<string, JavMeta> }) {
  const { settings } = useSettings();
  const [dlg, setDlg] = useState(false);
  // คิดใหม่เฉพาะตอนรายชื่อ ข้อมูลหนัง หรือรูปที่เลือกไว้เปลี่ยน · เดิมคิดลิงก์รูปทุกคนทุกครั้งที่วาด กดพับเมนูแล้วค้าง 1.7 วินาที (BUGS ข้อ 971)
  const photos = settings?.javActressPhotos;
  const todo = useMemo(() => p.names.filter((n) => !getActressPhoto(photos, n)), [p.names, photos]);
  const withLinks = useMemo(() => p.names.filter((n) => photoUrlsOf(n, p.javMap).length > 0), [p.names, p.javMap]);
  // กดไม่ได้เฉพาะตอนไม่มีอะไรให้ทำเลย ไม่มีลิงก์รูปสักคนและทุกคนมีรูปแล้ว · มีคนยังไม่มีรูปแต่ไม่มีลิงก์ ยังเปิดหน้าต่างไปใส่รูปเองหรือครอปจากปกได้
  const why = !withLinks.length && !todo.length ? "ข้อมูลเรื่องไม่มีลิงก์รูปนักแสดง ดึงข้อมูลเรื่องจากรหัสก่อน" : undefined;
  return (
    <>
      {/* กดแล้วขึ้นหน้าต่างให้เลือกคนก่อนดึง เลขบนปุ่มคือคนที่ยังไม่มีรูป (BUGS ข้อ 584.53) */}
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-main")}
        aria-disabled={!!why || undefined}
        title={why ?? `เลือกนักแสดงที่จะดึงรูปจากเว็บ หรือใส่รูปเอง ยังไม่มีรูป ${todo.length} คน`}
        onClick={() => {
          if (!why) setDlg(true);
        }}
        data-jav-act-fetch-all
      >
        <IcDownload size={14} />
        ดึงรูปนักแสดง ({todo.length})
      </button>
      {dlg && <JavActressPhotoDialog names={p.names} javMap={p.javMap} onClose={() => setDlg(false)} />}
    </>
  );
}
