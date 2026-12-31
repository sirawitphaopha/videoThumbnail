/* ตัวเปิดหน้าต่างครอป/ปรับรูป (CropDialog ตัวเดียวกับหน้าใส่โปสเตอร์) เพื่อสร้างรูปนักแสดงจากปกหนังหรือไฟล์รูป */
import { useEffect, useState } from "react";
import CropDialog, { type CropChoice } from "../../components/CropDialog";
import { LoadPill } from "../../components/ui";
import { SayBox, useSay } from "../../components/Say";
import { javApi, pickFile, posterApi, type JavMeta, type Movie, type PosterInfo } from "../../lib/api";
import { withActressPhoto } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

export async function resolveMovieCoverPath(m: Movie, meta?: JavMeta): Promise<string> {
  const local = m.shownLink?.source || m.linked?.[0]?.source;
  if (local) return local;
  if (meta?.coverUrl) {
    try {
      return await javApi.downloadCover(meta.coverUrl, meta.code || m.name);
    } catch {
      /* ตกไปใช้ thumb ในเครื่อง */
    }
  }
  return m.thumb || "";
}

export default function JavActressCrop(p: {
  actressName: string;
  imagePath: string;
  onClose: () => void;
  /** หน้าต่างดึงรูปส่งมา เก็บไฟล์แล้วคืนที่อยู่ ไม่ตั้งเป็นรูปที่ใช้จนกว่าผู้ใช้กดบันทึก (BUGS ข้อ 584.121) */
  onStaged?: (path: string) => void;
}) {
  const { settings, update } = useSettings();
  const { say, said, hush } = useSay();
  const [info, setInfo] = useState<PosterInfo | null>(null);
  const [busy, setBusy] = useState(true);

  const openImg = async (path: string) => {
    setBusy(true);
    try {
      // target "link" ใช้ช่องรูปชุดแยก ไม่แตะรูปที่เลือกไว้ในหน้าใส่โปสเตอร์ และกดใช้แล้วไม่เก็บรูปลงช่องปกใด แค่คืนไฟล์ภาพ
      // เดิมไม่ส่ง target รูปนักแสดงไปทับรูปที่เตรียมไว้ในหน้าใส่โปสเตอร์ กดใส่ปกแล้วไฟล์หนังได้รูปนักแสดง (AUDIT-2026-12-12 ข้อ 3 · BUGS ข้อ 436.3)
      const opened = await posterApi.open(path, "link");
      setInfo(opened);
    } catch (e) {
      say({ kind: "bad", title: "เปิดรูปไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- เปิดรูปครั้งเดียวต่อที่อยู่ ขึ้นว่ากำลังทำระหว่างรอ
    void openImg(p.imagePath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.imagePath]);

  const onUse = async (c: CropChoice) => {
    setBusy(true);
    try {
      // รูปที่หน้าต่างครอปทำมาแล้ว (target link) ใช้ต่อได้เลย ไม่ต้องทำซ้ำ
      const saved = await javApi.saveActressPhoto(p.actressName, c.render.preview);
      if (p.onStaged) {
        p.onStaged(saved);
      } else {
        await update({ javActressPhotos: withActressPhoto(settings?.javActressPhotos, p.actressName, saved) });
      }
      p.onClose();
    } catch (e) {
      say({ kind: "bad", title: "บันทึกรูปนักแสดงไม่สำเร็จ", detail: String(e) });
      setBusy(false);
    }
  };

  if (busy && !info) return <LoadPill text="กำลังเปิดหน้าต่างปรับรูป…" />;
  if (!info) return <SayBox said={said} title="ปรับรูปนักแสดง" onClose={p.onClose} />;

  return (
    <>
      <CropDialog
        key={info.path}
        info={info}
        start={null}
        target="link"
        defaultFormat={(settings?.posterFormat ?? "jpg") as "jpg" | "png"}
        defaultQuality={settings?.jpgQuality ?? 90}
        onCancel={p.onClose}
        onUse={(c) => void onUse(c)}
        onPickImage={async () => {
          const picked = await pickFile("image");
          if (picked) void openImg(picked);
        }}
      />
      <SayBox said={said} title="ปรับรูปนักแสดง" onClose={hush} />
    </>
  );
}
