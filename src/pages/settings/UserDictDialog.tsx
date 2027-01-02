/* คำที่ผู้ใช้เพิ่มลงพจนานุกรมของตัวแก้คำ OCR ดู แก้ ลบ เพิ่มได้ (BUGS ข้อ 242.2 ค่าตั้งซับไตเติลข้อ 9)
   ไฟล์ละภาษา แยกคำกับชื่อคน · กดคำเพื่อแก้ กดกากบาทเพื่อลบ ช่องท้ายไฟล์ไว้เพิ่มคำ
   แก้แล้วมีผลกับการอ่าน OCR รอบถัดไป (ตัวแก้คำโหลดไฟล์ใหม่ตอนเริ่มอ่าน) */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { IcClose } from "../../components/icons";
import { ocrApi, type UserDictFile } from "../../lib/api";
import type { SetOpen } from "./setCtx";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "../../components/ThaiInput";

const kindName = (f: UserDictFile) => (f.kind === "names" ? "ชื่อเฉพาะ" : "คำ");

export default function UserDictDialog({
  open,
  onClose,
  toast,
}: {
  open: boolean;
  onClose: () => void;
  toast: SetOpen["toast"];
}) {
  const [files, setFiles] = useState<UserDictFile[] | null | "bad">(null);
  const [edit, setEdit] = useState<{ file: string; from: string; to: string } | null>(null);
  const [add, setAdd] = useState<Record<string, string>>({});
  // ไฟล์คำไทยกับอังกฤษขึ้นเสมอแม้ยังไม่มีไฟล์ จะได้เพิ่มคำแรกได้
  const reload = () =>
    ocrApi.userDictList().then(
      (l) =>
        setFiles(
          [
            ...l,
            ...[
              ["th_TH_user.xml", "th_TH"],
              ["en_US_user.xml", "en_US"],
            ]
              .filter(([f]) => !l.some((x) => x.file === f))
              .map(([file, lang]): UserDictFile => ({ file, lang, kind: "words", entries: [], error: null })),
          ].sort((a, b) => a.file.localeCompare(b.file)),
        ),
      () => setFiles("bad"),
    );
  useEffect(() => {
    if (open) void reload();
  }, [open]);
  const fail = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  const save = (file: string, from: string, to: string) => {
    ocrApi.userDictSet(file, from, to).then(() => {
      setEdit(null);
      void reload();
    }, fail("แก้คำไม่ได้"));
  };
  const del = (file: string, w: string) => {
    ocrApi.userDictRemove(file, w).then(() => void reload(), fail("ลบคำไม่ได้"));
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="menu"
      title="คำที่เพิ่มลงพจนานุกรมของ OCR"
      width={760}
      actions={
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <IcClose />
          ปิด
        </button>
      }
    >
      <div className="small">
        คำกับชื่อที่เพิ่มจากหน้า OCR ตอนเจอคำที่ไม่รู้จัก กดคำเพื่อแก้ กดกากบาทเพื่อลบ มีผลกับการอ่าน OCR รอบถัดไป
        คำกับชื่อภาษาไทยมีผลกับป้ายคำที่ไม่รู้จักในหน้าแก้ซับด้วย
      </div>
      <div className="udict" data-udict>
        {files == null && <div className="skel" style={{ height: 60 }} />}
        {files === "bad" && <div className="toolbad">อ่านพจนานุกรมของผู้ใช้ไม่ได้</div>}
        {Array.isArray(files) && files.length === 0 && <div className="small">ยังไม่มีคำที่เพิ่มเอง</div>}
        {Array.isArray(files) &&
          files.map((f) => (
            <section key={f.file} className="udfile" data-udict-file={f.file}>
              <div className="udhead">
                <b>
                  {kindName(f)} ภาษา {f.lang}
                </b>
                <span className="small">
                  {f.file} {f.error ? "" : `มี ${f.entries.length.toLocaleString("en-US")} รายการ`}
                </span>
              </div>
              {f.error && (
                <div className="toolbad" role="alert" data-udict-bad>
                  อ่านไฟล์นี้ไม่ได้ คำเดิมยังอยู่ในไฟล์ ปิดโปรแกรมที่เปิดไฟล์นี้อยู่แล้วเปิดหน้าต่างนี้ใหม่ ({f.error})
                </div>
              )}
              <div className="udwords" hidden={!!f.error}>
                {f.entries.map((w) =>
                  edit && edit.file === f.file && edit.from === w ? (
                    <span key={w} className="udword on">
                      <ThaiInput
                        autoFocus
                        value={edit.to}
                        onChange={(t) => setEdit({ ...edit, to: t })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && edit.to.trim()) save(f.file, w, edit.to.trim());
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setEdit(null);
                          }
                        }}
                        onBlur={() => setEdit(null)}
                        label={`แก้คำ ${w}`}
                      />
                    </span>
                  ) : (
                    <span key={w} className="udword" data-udict-word={w}>
                      <button
                        type="button"
                        className="udtext"
                        title="กดเพื่อแก้"
                        onClick={() => setEdit({ file: f.file, from: w, to: w })}
                      >
                        {w}
                      </button>
                      <button
                        type="button"
                        className="udx"
                        aria-label={`ลบ ${w}`}
                        title="ลบคำนี้"
                        onClick={() => del(f.file, w)}
                      >
                        <IcClose size={11} />
                      </button>
                    </span>
                  ),
                )}
                <ThaiInput
                  className="udadd"
                  placeholder="เพิ่มคำ กด Enter"
                  value={add[f.file] ?? ""}
                  onChange={(t) => setAdd({ ...add, [f.file]: t })}
                  onKeyDown={(e) => {
                    const v = (add[f.file] ?? "").trim();
                    if (e.key === "Enter" && v) {
                      save(f.file, "", v);
                      setAdd({ ...add, [f.file]: "" });
                    }
                  }}
                  label={`เพิ่มคำลง ${f.file}`}
                  inputProps={{ "data-udict-add": f.file }}
                />
              </div>
            </section>
          ))}
      </div>
    </Dialog>
  );
}
