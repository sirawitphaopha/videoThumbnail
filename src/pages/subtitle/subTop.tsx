/* แถบของหน้าซับบนแถบชื่อโปรแกรม (แยกจาก useSubPageView.tsx BUGS ข้อ 1194) */
import type { Sv1 } from "./useSubPageView";
import { Keep, Seg } from "../../components/ui";
import { IbPencil, IbTable, IbWand, IcExtract, IcFile, IcFolder, IcSubtitle } from "../../components/icons";
import { closeDoc } from "../../lib/subEdit";
import { nameOf } from "./subPageShared";
import Dropdown from "../../components/Dropdown";

/** เมนูของซับภาพใหม่ */
function SubNewSeg({ pg }: { pg: Sv1 }) {
  const { newKind, imgMode, setImgMode } = pg;
  return (
    <>
      {newKind === "image" && (
        <span className="subpage-seg" data-sub-mode data-sub-newimage>
          <Seg
            small
            label="งานที่ทำกับซับนี้"
            value={imgMode === "edit" ? "edit" : "ocr"}
            onChange={(v) => {
              if (v !== "view") setImgMode(v);
            }}
            options={[
              {
                value: "view",
                label: (
                  <>
                    <IcSubtitle size={14} />
                    ดูซับ
                  </>
                ),
                off: "ซับภาพใหม่ยังไม่มีภาพ บันทึกเป็น PGS ก่อนจึงดูได้",
              },
              {
                value: "ocr",
                label: (
                  <>
                    <IbWand size={14} />
                    OCR เป็นตัวหนังสือ
                  </>
                ),
              },
              {
                value: "edit",
                label: (
                  <>
                    <IbTable size={14} />
                    แก้ซับกับวิดีโอ
                  </>
                ),
              },
            ]}
          />
        </span>
      )}
    </>
  );
}

/** เมนูของซับภาพ ดู OCR แก้ */
function SubImgSeg({ pg }: { pg: Sv1 }) {
  const { st, isImage, imgMode, setImgMode, ocrDoc } = pg;
  return (
    <>
      {st && isImage(st) && (
        <span className="subpage-seg" data-sub-mode>
          <Seg
            small
            label="งานที่ทำกับซับนี้"
            value={imgMode}
            onChange={setImgMode}
            options={[
              {
                value: "view",
                label: (
                  <>
                    <IcSubtitle size={14} />
                    ดูซับ
                  </>
                ),
              },
              {
                value: "ocr",
                label: (
                  <>
                    <IbWand size={14} />
                    OCR เป็นตัวหนังสือ
                  </>
                ),
              },
              {
                value: "edit",
                label: (
                  <>
                    <IbTable size={14} />
                    แก้ซับกับวิดีโอ
                  </>
                ),
                off: ocrDoc ? undefined : "ซับรูปต้อง OCR เป็นตัวหนังสือก่อน แล้วกดไปหน้าแก้ซับในหน้า OCR",
              },
            ]}
          />
        </span>
      )}
    </>
  );
}

/** เมนูของซับข้อความ */
function SubTextSeg({ pg }: { pg: Sv1 }) {
  const { st, isBitmap, newKind, subTab, setSubTab } = pg;
  return (
    <>
      {st && !isBitmap(st) && newKind !== "image" && (
        <span className="subpage-seg" data-sub-tabs>
          <Seg
            small
            label="แบบการดู"
            value={subTab}
            onChange={setSubTab}
            options={[
              {
                value: "aeg",
                label: (
                  <>
                    <IbTable size={14} />
                    แบบ Aegisub
                  </>
                ),
              },
              {
                value: "long",
                label: (
                  <>
                    <IcFile size={14} />
                    แบบอ่านยาว
                  </>
                ),
              },
              {
                value: "pad",
                label: (
                  <>
                    <IbPencil size={14} />
                    แบบ notepad
                  </>
                ),
              },
            ]}
          />
        </span>
      )}
    </>
  );
}

/** แถบของหน้าซับบนแถบชื่อโปรแกรม */
export function subTop(pg: Sv1) {
  const {
    file,
    whenSaved,
    setFile,
    setErr,
    setView,
    setExp,
    setVideoErr,
    setImgMode,
    busy,
    many,
    view,
    addSub,
    pickTrack,
    label,
    canExport,
    st,
    expWhy,
    exportBusy,
    item,
    si,
    doExport,
    newKind,
    pick,
    addVideo,
  } = pg;
  const top = (
    <span className="ttl-sub subpage-bar" data-sub-bar>
      <span className="sv-sep" aria-hidden />
      {/* ซับใหม่สร้างจากหน้านี้ ปุ่มพากลับหน้าซับไตเติลที่เลือกแบบซับ · ยังไม่บันทึกถามก่อน (BUGS ข้อ 260 พี่กันสั่ง "เรากดจากหน้าซับไตเติล มันควรกดกลับไปหน้านั้น") */}
      {/* เปิดไฟล์ใดก็ตามในหน้านี้ ปุ่มนี้ปิดไฟล์กลับหน้าซับไตเติล รวมหน้า OCR (BUGS ข้อ 262.2 พี่กันบอก "ไปหน้าเสียงเเละซับอีกละะะะะ…ไม่มีทางปิดหน้า OCR ได้เลย") */}
      {
        file ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              whenSaved(() => {
                closeDoc();
                setFile(null);
                setErr(null);
                setView(null);
                setExp(null);
                setVideoErr(null);
                setImgMode("view");
              })
            }
            data-subtitle-go-back
          >
            <IcSubtitle size={14} />
            กลับหน้าซับไตเติล
          </button>
        ) : null /* ยังไม่เปิดไฟล์ไม่มีปุ่มไปหน้าเสียงและซับ (BUGS ข้อ 266 พี่กันบอก "เราอยู่หน้านี้ จะกดกลับไปหน้าเสียงซับทำไม") */
      }
      {file && !busy && (
        <>
          <b className="subpage-name" title={file.path} data-tauri-drag-region data-sub-name>
            {nameOf(file.path)}
          </b>
          {file.video && (
            <span className="small subpage-name" title={file.video} data-tauri-drag-region>
              ดูคู่กับ {nameOf(file.video)}
            </span>
          )}
          {/* เลือกแทร็กเป็นดรอปดาวน์ แทนแถวแทร็กเดิมที่กินที่ส่วนบน · เพิ่มไฟล์ซับอยู่ท้ายรายการ (มอคอัป OCR ที่พี่กันเคาะ) */}
          {many && view && (
            <span className="ttl-dd" data-sub-list>
              <Dropdown
                label="ซับที่แก้"
                value={view}
                portal
                onChange={(v) => {
                  if (v === "__add") void addSub();
                  else pickTrack(v);
                }}
                options={[
                  ...file.subs.map((t, i) => ({ value: t.key, label: label(t, i) })),
                  ...(file.movie ? [{ value: "__add", label: "เพิ่มไฟล์ซับที่แยกจากหนัง" }] : []),
                ]}
              />
            </span>
          )}
          {canExport && st && (
            <button
              type="button"
              className={"btn " + (expWhy || exportBusy ? "btn-wait" : "btn-ghost")}
              aria-disabled={!!expWhy || exportBusy || undefined}
              title={
                expWhy ??
                (item
                  ? `เก็บซับที่ ${si + 1} เป็นไฟล์ .${item.ext} ไว้ที่โฟลเดอร์ ${nameOf(file.path).replace(/\.[^.]+$/, "")} แยกไฟล์ ข้างไฟล์หนัง`
                  : undefined)
              }
              onClick={() => {
                if (!expWhy && item && !exportBusy) void doExport(st.key, `ซับที่ ${si + 1}`, item);
              }}
              data-sub-export={si}
            >
              <Keep all={["Export", "กำลัง Export…"]} icon={<IcExtract size={14} />}>
                {exportBusy ? "กำลัง Export…" : "Export"}
              </Keep>
            </button>
          )}
        </>
      )}
      <span className="ttl-gap" data-tauri-drag-region />
      {file && !busy && (
        <>
          {/* ซับภาพใหม่ เมนูสามแบบเหมือนซับ PGS เริ่มที่หน้า OCR แบบเปล่า ยังไม่มีภาพจึงดูซับไม่ได้ (BUGS ข้อ 261.1 261.3 พี่กันสั่ง "หน้าที่เราต้องการมันคือหน้า ocr ที่เป้นแบบเปล่า") */}
          <SubNewSeg pg={pg} />
          <SubImgSeg pg={pg} />
          <SubTextSeg pg={pg} />
          {/* หน้า OCR แบบเปล่า ปุ่มเปิดไฟล์ซับภาพแทนเพิ่มไฟล์วิดีโอ เดิมเลือกหนังที่มี PGS แล้วได้แค่ภาพหนังคู่ ไม่มีอะไรบอก (BUGS ข้อ 262 พี่กันบอก "กดเปิดไฟล์ PGS เเล้วไม่เห้นอะไรเด้งบอกเลยยย") */}
          {newKind === "image" && (
            <button
              type="button"
              className="btn btn-main"
              onClick={() => void pick()}
              title="เปิดไฟล์หนังที่มีซับ PGS หรือไฟล์ซับภาพ .sup .idx แล้วอ่านภาพเป็นตัวหนังสือในหน้านี้"
              data-sub-open-pgs
            >
              <IcFolder size={14} />
              เปิดไฟล์ซับภาพ
            </button>
          )}
          {/* เพิ่มไฟล์วิดีโอยังอยู่คู่กับปุ่มเปิดไฟล์ซับภาพ (BUGS ข้อ 262.1 พี่กันถาม "เเล้วจะเอาวิดีโอเข้ายังไง") */}
          {!file.movie && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void addVideo()}
              title="เพิ่มไฟล์วิดีโอคู่กับซับ แล้วตัวดูซับแสดงภาพหนังกับคลื่นเสียง"
              data-sub-addvideo-page
            >
              <IcFile size={14} />
              {file.video ? "เปลี่ยนไฟล์วิดีโอ" : "เพิ่มไฟล์วิดีโอ"}
            </button>
          )}
          {file.movie && file.subs.length === 0 && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void addSub()}
              title="เพิ่มไฟล์ซับที่แยกจากหนัง มาดูคู่กับหนังเรื่องนี้"
              data-sub-addsub
            >
              <IcFile size={14} />
              เพิ่มไฟล์ซับ
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void pick()}
            title="เปิดไฟล์หนังหรือไฟล์ซับอื่น หรือลากไฟล์มาวางที่หน้านี้"
            data-sub-openother
          >
            <IcFolder size={14} />
            เปิดไฟล์อื่น
          </button>
        </>
      )}
    </span>
  );
  return { top };
}
export type Sv2 = Sv1 & ReturnType<typeof subTop>;
