/* เนื้อหน้าซับไตเติล ตัวดูซับ ตัวแก้ซับ OCR และหน้าต่างถามก่อนเปลี่ยนไฟล์
   แยกจาก SubtitlePage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import type { SpCtx } from "./subPageCtx";
import { subDocApi } from "../../lib/api";
import { SubDrop, SubExpMsg, SubGuard } from "./SubPageBits";
import { IbPencil, IcFile } from "../../components/icons";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { nameOf, PLANNED } from "./subPageShared";
import { isNewSub } from "../../components/subedit/useSeSave";
import OcrPage from "../ocr/OcrPage";
import SubViewer from "../../components/SubViewer";
import SubEditor from "../../components/subedit/SubEditor";

export default function SubPageBody({ pg }: { pg: SpCtx }) {
  const {
    addSub,
    addVideo,
    busy,
    err,
    file,
    imgMode,
    isImage,
    isBitmap,
    ocrDoc,
    onSettings,
    open,
    over,
    refStream,
    setErr,
    setFile,
    setImgMode,
    setVideoErr,
    setView,
    st,
    subTab,
    videoErr,
  } = pg;
  const newDoc = (image: boolean) => {
    subDocApi.newDoc(image).then(
      (p) => open(p),
      (e) => setErr(`สร้างซับใหม่ไม่ได้ ${String(e)}`),
    );
  };
  return (
    <>
      <div className="ag">
        <SubDrop pg={pg} />
        {/* เปิดหน้าแก้ซับไฟล์เปล่า วางในหน้าเลย ไม่เด้งหน้าต่าง (BUGS ข้อ 251 258.4 251.2) ซับตัวหนังสือ (ASS) หรือซับภาพ (บันทึกเป็น PGS) */}
        {!file && !busy && (
          <div className="subnew-wrap" data-sub-newpick>
            <div className="subnew-head">
              <b>
                <IbPencil size={15} /> เปิดหน้าแก้ซับเปล่า
              </b>
              <span className="small">
                <Phr>พิมพ์ข้อความและตั้งเวลาในหน้าแก้ซับ กดบันทึกครั้งแรกแล้วโปรแกรมถามที่เก็บไฟล์</Phr>
              </span>
            </div>
            <div className="subnew">
              <button
                type="button"
                className="btn btn-ghost subnew-opt"
                onClick={() => newDoc(false)}
                data-sub-new-text
              >
                <b>ซับตัวหนังสือ</b>
                <span className="small">ไฟล์ ASS ปรับสี ฟอนต์ และตำแหน่งได้</span>
              </button>
              {/* หน้าแก้ซับภาพยังไม่ได้ทำ กดไม่ได้ บอกเหตุผลติดปุ่ม (BUGS ข้อ 261.4 พี่กันสั่ง "ทำให้กดไม่ได้ เพราะยังไม่ได้ทำ") · หน้า OCR แบบเปล่าของข้อ 261.3 ยังอยู่ใน OcrPage blank */}
              <button
                type="button"
                className="btn btn-wait subnew-opt"
                aria-disabled="true"
                title="หน้าแก้ซับภาพยังไม่ได้ทำ"
                data-sub-new-image
              >
                <b>ซับภาพ</b>
                <span className="small">หน้าแก้ซับภาพยังไม่ได้ทำ จึงยังเลือกไม่ได้</span>
              </button>
              {/* หน้า OCR แบบเปล่า (BUGS ข้อ 261.5 พี่กันสั่ง "เพิ่มปุ่ม OCR เข้ามา") สร้างไฟล์ซับภาพใหม่แล้วเปิดเป็น OcrPage blank */}
              <button type="button" className="btn btn-ghost subnew-opt" onClick={() => newDoc(true)} data-sub-new-ocr>
                <b>OCR</b>
                <span className="small">หน้า OCR แบบเปล่า อ่านภาพซับเป็นตัวหนังสือ</span>
              </button>
            </div>
          </div>
        )}
        {file && !over && err && (
          <div className="stat bad" data-sub-err>
            <CardIcon kind="bad" />
            <div style={{ flex: 1 }}>
              <b>{err}</b>
              <div className="minirow">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setErr(null)}>
                  ปิด
                </button>
              </div>
            </div>
          </div>
        )}
        {videoErr && (
          <div className="stat bad" data-sub-videoerr>
            <CardIcon kind="bad" />
            <div style={{ flex: 1 }}>
              <b>{videoErr}</b>
              <div className="minirow">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVideoErr(null)}>
                  ปิด
                </button>
              </div>
            </div>
          </div>
        )}

        {busy ? (
          <div className="card" aria-busy="true" data-sub-busy>
            <Skel w="40%" h={18} />
            <Skel w="100%" h={34} style={{ marginTop: 10 }} />
          </div>
        ) : file && file.subs.length === 0 ? (
          <div className="stat info" data-sub-file>
            <CardIcon kind="info" />
            <div>
              <b>ไฟล์นี้ไม่มีซับในตัว</b>
              <Phr>เพิ่มไฟล์ซับเพื่อดูคู่กับหนังเรื่องนี้</Phr>
              <div className="minirow">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void addSub()}
                  data-sub-addsub-empty
                >
                  <IcFile size={15} />
                  เพิ่มไฟล์ซับ
                </button>
              </div>
            </div>
          </div>
        ) : null}
        <SubExpMsg pg={pg} />

        {!file && !busy && (
          <div className="small" data-sub-planned>
            <div style={{ marginBottom: 4 }}>สิ่งที่จะเพิ่มในหน้านี้ตามโรดแมป</div>
            <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
              {PLANNED.map((t) => (
                <li key={t}>
                  <Phr>{t}</Phr>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* ซับรูปทุกชนิดไปตัวดูซับรูป โหมด OCR กับแก้ซับเฉพาะชนิดที่ OCR ได้ (BUGS ข้อ 174.9) */}
        {/* ซับภาพใหม่ หน้า OCR แบบเปล่า สลับไปหน้าแก้ซับได้จากเมนูบนแถบชื่อ (BUGS ข้อ 261.3) */}
        {st && file && !busy && isNewSub(file.path) === "image" && imgMode !== "edit" ? (
          <OcrPage blank key={st.key} track={st} movie="" onEdit={() => setImgMode("edit")} />
        ) : (
          st &&
          file &&
          !busy &&
          (isBitmap(st) && !(isImage(st) && imgMode === "edit" && ocrDoc) ? (
            isImage(st) && imgMode === "ocr" ? (
              <OcrPage
                key={st.key}
                track={st}
                movie={file.movie ? file.path : (file.video ?? "")}
                onEdit={() => setImgMode("edit")}
              />
            ) : (
              <SubViewer
                inline
                onOcr={isImage(st) ? () => setImgMode("ocr") : undefined}
                tab={subTab}
                key={`${st.key}|${file.video ?? ""}`}
                track={st}
                movie={file.movie ? file.path : (file.video ?? "")}
                refStream={refStream}
                refIdx={file.refIdx}
                onAddMovie={!file.movie ? () => void addVideo() : undefined}
                onClose={() => setView(null)}
              />
            )
          ) : (
            <SubEditor
              key={st.key}
              track={st}
              tab={isNewSub(file.path) === "image" ? "aeg" : subTab}
              moviePath={file.path}
              video={file.movie ? file.path : (file.video ?? "")}
              refStream={refStream}
              refIdx={file.refIdx}
              label={st.inMovie ? `${nameOf(file.path)} ซับที่ ${file.subs.indexOf(st) + 1}` : nameOf(st.src)}
              fps={file.vid?.fps ?? null}
              playRes={file.vid?.res ?? null}
              onAddMovie={!file.movie ? () => void addVideo() : undefined}
              onSettings={onSettings}
              onMovieMoved={(from, to) => setFile((f) => (f && f.movie && f.path === from ? { ...f, path: to } : f))}
            />
          ))
        )}
      </div>
      <SubGuard pg={pg} />
    </>
  );
}
