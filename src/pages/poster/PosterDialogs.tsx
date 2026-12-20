/* หน้าต่างซ้อนของหน้าใส่โปสเตอร์ รายละเอียดงาน ครอป รูปในโฟลเดอร์ · หน้าต่างถามก่อนทำอยู่ PosterAsks.tsx
   แยกจาก PosterPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import Dialog from "../../components/Dialog";
import FullView from "../../components/FullView";
import CropDialog from "../../components/CropDialog";
import { LoadPill, Phr } from "../../components/ui";
import { AskClear, AskDelete, AskMp4, AskStop } from "./PosterAsks";
import { FolderImages } from "./parts";
import CropFine from "../../components/crop/CropFine";
import type { PoCtx } from "./posterCtx";

/** ชนิดไฟล์เริ่มต้นของหน้าต่างครอป ตามรูปต้นทาง PNG TIFF BMP WebP เริ่มที่ PNG · JPG เริ่มที่ JPG · ชนิดอื่นใช้ค่าตั้ง
    ตรงกับฝั่ง Rust out_format ของปกจับคู่ (BUGS ข้อ 203.76 เดิมเริ่มที่ค่าตั้ง JPG ทุกรูป รูป PNG ที่แคปจากเฟรมจึงได้ JPG) */
const formatFor = (ext: string, setting: "jpg" | "png"): "jpg" | "png" =>
  ["png", "tif", "tiff", "bmp", "webp"].includes(ext.toLowerCase())
    ? "png"
    : ["jpg", "jpeg"].includes(ext.toLowerCase())
      ? "jpg"
      : setting;

export default function PosterDialogs({ pg }: { pg: PoCtx }) {
  const {
    big,
    cancelCrop,
    choice,
    cropOpen,
    fineOpen,
    listOpen,
    loadPoster,
    loading,
    moviePath,
    poster,
    rendering,
    runMore,
    setBig,
    setChoice,
    setCropOpen,
    setFineOpen,
    setListOpen,
    setRunMore,
    setUserCrop,
    settings,
  } = pg;
  return (
    <>
      {loading === "poster" && <LoadPill text="กำลังอ่านรูป…" />}
      {loading === "movie" && <LoadPill text="กำลังอ่านไฟล์หนัง…" />}
      {rendering && <LoadPill text="กำลังทำรูป…" />}
      {runMore && (
        <Dialog
          open
          onClose={() => setRunMore(null)}
          width={520}
          title={runMore.title}
          actions={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRunMore(null)}>
              ปิด
            </button>
          }
        >
          <div
            data-run-detail
            style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, overflowWrap: "anywhere" }}
          >
            {runMore.lines.map((l, i) => (
              <div key={i}>
                <Phr>{l}</Phr>
              </div>
            ))}
          </div>
        </Dialog>
      )}
      {cropOpen && poster && (
        <CropDialog
          key={poster.path}
          info={poster}
          start={choice}
          movie={moviePath}
          defaultFormat={formatFor(poster.ext, (settings?.posterFormat ?? "jpg") as "jpg" | "png")}
          defaultQuality={settings?.jpgQuality ?? 90}
          onCancel={() => {
            if (choice) setCropOpen(false);
            else void cancelCrop();
          }}
          onUse={(c) => {
            setChoice(c);
            setUserCrop(true);
            setCropOpen(false);
          }}
          onPickImage={loadPoster}
        />
      )}
      {fineOpen && poster && choice && (
        <CropFine
          info={poster}
          start={choice}
          used
          onClose={() => setFineOpen(false)}
          onUse={(c) => {
            setChoice(c);
            setUserCrop(true);
          }}
        />
      )}
      <FolderImages
        open={listOpen}
        movie={moviePath}
        formatOf={(ext) => formatFor(ext, (settings?.posterFormat ?? "jpg") as "jpg" | "png")}
        onClose={() => setListOpen(false)}
        onPick={(f) => {
          setListOpen(false);
          loadPoster(f);
        }}
      />

      {big && (
        <FullView
          src={big.src}
          thumb={big.src}
          originRect={big.rect}
          info={{ name: big.name }}
          onClose={() => setBig(null)}
        />
      )}
      <AskMp4 pg={pg} />
      <AskDelete pg={pg} />
      <AskStop pg={pg} />
      <AskClear pg={pg} />
    </>
  );
}
