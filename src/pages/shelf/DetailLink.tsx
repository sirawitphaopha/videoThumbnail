/* แผงรายละเอียด ปุ่มจับคู่รูปปก และการ์ดปกที่จับคู่ไว้ · การทำงานอยู่ useLinkCard.ts ข้อความที่มาอยู่ linkSource.ts · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import Dialog from "../../components/Dialog";
import { IbCrop, IbTrash, IcFolder, IcLink, IcMix, IcPoster } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import { useToast } from "../../components/Toasts";
import { CardIcon, Keep, Phr, Seg } from "../../components/ui";
import { linkApi, type Geometry, type Movie } from "../../lib/api";
import { openLinkRow } from "../../lib/linkJob";
import type { PosterStart } from "../poster/PosterPage";
import { baseName } from "./common";
import LinkCrop from "./LinkCrop";
import { whereAll } from "./linkSource";
import { useLinkCard, type LinkCardProps } from "./useLinkCard";

/** ปุ่มจับคู่รูปปก เรื่องที่ยังไม่มีปกจับคู่ · พาไปแถวของเรื่องนี้ในตารางตรวจผล เลือกรูปหรือลากรูปมาวางที่นั่น (มอคอัปทางที่ 3) */
export function LinkPairButton({ m, onPage }: { m: Movie; onPage: (pg: Page) => void }) {
  const toast = useToast();
  const block = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null;
  return (
    <button
      type="button"
      className={"btn " + (block ? "btn-wait" : "btn-pair-cover")}
      aria-disabled={!!block || undefined}
      title={block ?? undefined}
      data-shelflink
      onClick={async () => {
        if (block) return;
        try {
          await openLinkRow(m.id);
          onPage("link");
        } catch (e) {
          toast({ kind: "bad", title: "เปิดตารางจับคู่ไม่ได้", detail: String(e) });
        }
      }}
    >
      <IcLink size={15} />
      จับคู่รูปปก
    </button>
  );
}

/** ค่าที่ใช้ตอนรวมเข้าไฟล์จากสำเนา รูปต้นฉบับหายแล้ว · สำเนาครอปมาแล้ว ใช้ทั้งรูป */
const WHOLE: Geometry = { rotate: 0, flip: false, mode: "original", pad: "#f6dbe5", x: 0, y: 0, w: 1, h: 1 };

/** ยืนยันก่อนเอาปกออก บอกว่าไฟล์ไหนลงถังขยะ */
function RemoveDialog({
  m,
  open,
  busy,
  onClose,
  onRemove,
}: {
  m: Movie;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  const linked = m.linked ?? [];
  const trash = linked.filter((x) => x.owned && x.store === "beside" && x.file).map((x) => baseName(x.file!));
  const hasApp = linked.some((x) => (x.owned && x.store === "app") || x.appCopy);
  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      kind="work"
      confirm
      title={<>เอาปกจับคู่ของ {m.name} ออก</>}
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (!busy) onClose();
            }}
          >
            ไม่เอาออก
          </button>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-bad")}
            aria-disabled={busy || undefined}
            data-link-remove-ok
            onClick={onRemove}
          >
            <Keep icon={<IbTrash size={15} />} all={["กำลังเอาออก…", "เอาปกออก"]}>
              {busy ? "กำลังเอาออก…" : "เอาปกออก"}
            </Keep>
          </button>
        </>
      }
    >
      <div className="small" style={{ fontSize: 14, color: "var(--txt2)" }}>
        {trash.length > 0 && (
          <div style={{ overflowWrap: "anywhere" }}>รูปที่โปรแกรมคัดลอกไว้ {trash.join(", ")} จะย้ายลงถังขยะ กู้คืนได้</div>
        )}
        {hasApp && <div>สำเนาในโปรแกรมจะย้ายลงถังขยะ กู้คืนได้</div>}
        <div>รูปต้นฉบับและไฟล์หนังไม่ถูกแตะ ส่วนไฟล์ที่โปรแกรมไม่ได้สร้างจะไม่ถูกลบ</div>
      </div>
    </Dialog>
  );
}

/** ปกที่จับคู่ไว้ (มอคอัปหน้า 5) · บอกที่มา ไม่ได้อยู่ในไฟล์ ไอคอนใน Windows ไม่เปลี่ยน · ครอปใหม่กับเปลี่ยนรูปพาไปตาราง แก้แล้วยืนยันอีกครั้งถึงเปลี่ยนบนชั้น
    เอาปกออก รูปที่โปรแกรมคัดลอกเองลงถังขยะ (พี่กันตอบตอนทำแผน) · รวมเข้าไฟล์พาไปหน้าใส่โปสเตอร์พร้อมรูปกับค่าครอป · เรื่องที่มีสองปก เลือกปกที่แสดงได้ */
export function LinkCard(p: LinkCardProps & { onMerge: (path: string, image: PosterStart) => void }) {
  const { m, c, onMerge } = p;
  const toast = useToast();
  const {
    frame,
    frameTime,
    shownFile,
    lost,
    noSource,
    mergeBlock,
    cropBlock,
    ask,
    setAsk,
    busy,
    cropOpen,
    setCropOpen,
    closeCrop,
    picked,
    changing,
    changeCover,
    revealCover,
    remove,
    go,
  } = useLinkCard(p);
  return (
    <div data-link-card style={{ marginBottom: 12 }}>
      <button
        type="button"
        className="stat stat-button linkpair-btn"
        style={{ marginTop: 0 }}
        onClick={() => void revealCover()}
        title={`เปิดโฟลเดอร์ที่เก็บรูป\nจากรูป ${baseName(c.source)}${c.cropped ? " และครอปแล้ว" : ""}\n${whereAll(c)}\nไอคอนไฟล์ใน Windows ไม่เปลี่ยน เพราะ Icaros อ่านปกจากในไฟล์`}
        data-link-where
      >
        <span style={{ flex: "none", marginTop: 1 }}>
          <IcLink size={16} />
        </span>
        <div>
          {/* สั้นสองบรรทัด รายละเอียดเต็มอยู่ตอนชี้ (พี่กันทัก 10 พ.ย. 2569 "ต้องเขียนอธิบายเยอะขนาดนี้เลยเหรอ") */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <b>ปกจับคู่</b>
          </div>
          {frame && (
            <div
              className="small"
              style={{ color: "var(--txt2)" }}
              data-link-frame={frame.n}
            >{`จากเฟรม ${frame.n.toLocaleString("en-US")}${(frame.time ?? frameTime) ? ` เวลา ${frame.time ?? frameTime}` : ""}`}</div>
          )}
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            marginLeft: "auto",
            flex: "none",
            color: "inherit",
          }}
        >
          <span className="small" style={{ opacity: 0.85, position: "relative", top: 1.5 }}>
            (
            {c.store === "app"
              ? "ปกเก็บในโปรแกรม"
              : c.store === "link"
                ? "ปกใช้รูปต้นฉบับ"
                : c.owned
                  ? "ปกเก็บข้างไฟล์หนัง"
                  : "ปกใช้รูปข้างไฟล์หนัง"}
            )
          </span>
          <span data-link-reveal style={{ display: "inline-flex", alignItems: "center" }} aria-hidden="true">
            <IcFolder size={15} />
          </span>
        </span>
      </button>
      {lost && (
        <div className="stat warn" style={{ marginTop: 8 }} data-link-lost>
          <CardIcon kind="warn" />
          <div>
            <b>หารูปไม่เจอ</b>
            <Phr>รูปถูกย้ายหรือลบไปแล้ว ปกที่เห็นเป็นภาพเล็กที่โปรแกรมจำไว้ กดเปลี่ยนรูปเพื่อจับคู่ใหม่</Phr>
          </div>
        </div>
      )}
      {m.fileCover && (
        <div className="setrow" style={{ borderTop: 0, padding: "8px 0 4px" }} data-link-pick>
          <div className="lbl" style={{ fontSize: 13.5 }}>
            ปกที่แสดง
          </div>
          <Seg
            small
            label="ปกที่แสดง"
            value={m.coverPick === "file" ? "file" : "linked"}
            onChange={(v) => {
              linkApi
                .coverPick(m.id, v)
                .catch((e) => toast({ kind: "bad", title: "เปลี่ยนปกที่แสดงไม่ได้", detail: String(e) }));
            }}
            options={[
              {
                value: "linked",
                label: (
                  <>
                    <IcLink size={14} />
                    ปกจับคู่
                  </>
                ),
              },
              {
                value: "file",
                label: (
                  <>
                    <IcPoster size={14} />
                    ปกในไฟล์
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
      <div className="actions" style={{ marginTop: 8 }}>
        <button
          type="button"
          className={"btn btn-sm " + (cropBlock ? "btn-wait" : "btn-ghost")}
          aria-disabled={!!cropBlock || undefined}
          title={cropBlock ?? undefined}
          data-link-recrop
          onClick={() => {
            if (!cropBlock) setCropOpen(true);
          }}
        >
          <IbCrop size={15} />
          ครอปใหม่
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (changing ? "btn-wait" : "btn-ghost")}
          aria-disabled={changing || undefined}
          data-link-rechange
          onClick={() => void changeCover()}
        >
          <IcPoster size={15} />
          เปลี่ยนรูป
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-link-remove onClick={() => setAsk(true)}>
          <IbTrash size={15} />
          เอาปกออก
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (mergeBlock ? "btn-wait" : "btn-main")}
          aria-disabled={!!mergeBlock || undefined}
          title={mergeBlock ?? undefined}
          data-link-merge
          onClick={() => {
            if (!mergeBlock)
              onMerge(m.path, noSource ? { path: shownFile, geo: WHOLE } : { path: c.source, geo: c.geo ?? WHOLE });
          }}
        >
          <IcMix size={15} />
          รวมเข้าไฟล์
        </button>
      </div>
      <RemoveDialog m={m} open={ask} busy={busy} onClose={() => setAsk(false)} onRemove={remove} />
      {cropOpen && (
        <LinkCrop
          movieId={m.id}
          orient={c.orient === "wide" ? "wide" : "tall"}
          pick={picked}
          onClose={closeCrop}
          onDone={() => {
            closeCrop();
            void go();
          }}
        />
      )}
    </div>
  );
}
