/* ตัวเปิดหน้าต่างครอป/ปรับรูป (CropDialog ตัวเดียวกับหน้าใส่โปสเตอร์) เพื่อสร้างรูปนักแสดงจากปกหนังหรือไฟล์รูป */
import { useEffect, useState } from "react";
import CropDialog, { type CropChoice } from "../../components/CropDialog";
import { LoadPill } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import { javApi, pickFile, posterApi, type JavMeta, type Movie, type PosterInfo } from "../../lib/api";
import { withActressPhoto } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

export async function resolveMovieCoverPath(m: Movie, meta?: JavMeta): Promise<string> {
  const local = m.shownLink?.source || m.linked?.[0]?.source;
  if (local) return local;
  if (meta?.coverUrl) {
    try { return await javApi.downloadCover(meta.coverUrl, meta.code || m.name); } catch { /* ตกไปใช้ thumb ในเครื่อง */ }
  }
  return m.thumb || "";
}

export default function JavActressCrop(p: {
  actressName: string;
  imagePath: string;
  onClose: () => void;
}) {
  const { settings, update } = useSettings();
  const toast = useToast();
  const [info, setInfo] = useState<PosterInfo | null>(null);
  const [busy, setBusy] = useState(true);

  const openImg = async (path: string) => {
    setBusy(true);
    try {
      const opened = await posterApi.open(path);
      setInfo(opened);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดรูปไม่สำเร็จ", detail: String(e) });
      p.onClose();
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void openImg(p.imagePath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.imagePath]);

  const onUse = async (c: CropChoice) => {
    setBusy(true);
    try {
      const rendered = await posterApi.render(c.geo, c.format, c.quality, { choose: true });
      const saved = await javApi.saveActressPhoto(p.actressName, rendered.preview);
      await update({ javActressPhotos: withActressPhoto(settings?.javActressPhotos, p.actressName, saved) });
      toast({ kind: "ok", title: `บันทึกรูปของ ${p.actressName} แล้ว` });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกรูปนักแสดงไม่สำเร็จ", detail: String(e) });
      setBusy(false);
    }
  };

  if (busy && !info) return <LoadPill text="กำลังเปิดหน้าต่างปรับรูป…" />;
  if (!info) return null;

  return (
    <CropDialog
      key={info.path}
      info={info}
      start={null}
      defaultFormat={(settings?.posterFormat ?? "jpg") as "jpg" | "png"}
      defaultQuality={settings?.jpgQuality ?? 90}
      onCancel={p.onClose}
      onUse={(c) => void onUse(c)}
      onPickImage={async () => {
        const picked = await pickFile("image");
        if (picked) void openImg(picked);
      }}
    />
  );
}
