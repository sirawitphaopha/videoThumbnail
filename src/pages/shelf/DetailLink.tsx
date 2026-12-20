/* แผงรายละเอียด ปุ่มจับคู่รูปปก และการ์ดปกที่จับคู่ไว้ · การทำงานอยู่ useLinkCard.ts ข้อความที่มาอยู่ linkSource.ts · แยกจาก Detail.tsx (BUGS ข้อ 739) */
import { IcFolder, IcLink, IcMix, IcPoster } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import { useToast } from "../../components/Toasts";
import { CardIcon, Phr, Seg } from "../../components/ui";
import { linkApi, type LinkedCover, type Movie } from "../../lib/api";
import { openLinkRow } from "../../lib/linkJob";
import { baseName } from "./common";
import { whereAll } from "./linkSource";
import { useLinkCard, type CoverMerge, type LinkFound } from "./useLinkCard";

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

/** ภาพที่มาจากเฟรมของหนัง บอกเลขเฟรมกับเวลา */
function LinkFrame({ m, c }: { m: Movie; c: LinkedCover }) {
  const { frame, frameTime } = useLinkCard(m, c);
  if (!frame) return null;
  return (
    <div
      className="small"
      style={{ color: "var(--txt2)" }}
      data-link-frame={frame.n}
    >{`จากเฟรม ${frame.n.toLocaleString("en-US")}${(frame.time ?? frameTime) ? ` เวลา ${frame.time ?? frameTime}` : ""}`}</div>
  );
}

/** ปุ่มปกจับคู่ กดเปิดโฟลเดอร์ที่เก็บรูป · beside อยู่ข้างปุ่มห่อเป็น MKV แถวเดียวกัน (BUGS ข้อ 899) */
export function LinkWhere({ m, c, beside = false }: { m: Movie; c: LinkedCover; beside?: boolean }) {
  const { revealCover } = useLinkCard(m, c);
  return (
    <button
      type="button"
      className="stat stat-button linkpair-btn"
      style={{ marginTop: 0 }}
      data-beside={beside || undefined}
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
        {!beside && <LinkFrame m={m} c={c} />}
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
  );
}

/** ปกที่จับคู่ไว้ (มอคอัปหน้า 5) · บอกที่มา ไม่ได้อยู่ในไฟล์ ไอคอนใน Windows ไม่เปลี่ยน · ปุ่มครอปใหม่ เปลี่ยนรูป เอาปกออก อยู่ใต้รูปปก DetailLinkTools.tsx (BUGS ข้อ 871)
    รวมเข้าไฟล์พาไปหน้าใส่โปสเตอร์พร้อมรูปกับค่าครอป · เรื่องที่มีสองปก เลือกปกที่แสดงได้ */
export function LinkCard({
  m,
  c,
  found,
  merge,
  besideWrap = false,
}: {
  m: Movie;
  c: LinkedCover;
  found: LinkFound;
  /** ไฟล์ที่ยังไม่ได้ห่อเป็น MKV ไม่ส่งมา ใช้ปุ่มห่อเป็น MKV ในการ์ดสภาพไฟล์ปุ่มเดียว (BUGS ข้อ 872.1) */
  merge: CoverMerge | null;
  /** ปุ่มปกจับคู่ไปอยู่ข้างปุ่มห่อเป็น MKV แล้ว การ์ดนี้เหลือส่วนที่เหลือ (BUGS ข้อ 899) */
  besideWrap?: boolean;
}) {
  const toast = useToast();
  const { lost } = found;
  return (
    <div data-link-card style={{ marginBottom: 12 }}>
      {!besideWrap && <LinkWhere m={m} c={c} />}
      {besideWrap && <LinkFrame m={m} c={c} />}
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
      {merge && (
        <div className="linkmerge">
          <button
            type="button"
            className={"btn btn-sm " + (merge.block ? "btn-wait" : "btn-main")}
            aria-disabled={!!merge.block || undefined}
            title={merge.block ?? undefined}
            data-link-merge
            onClick={() => {
              if (!merge.block) merge.run();
            }}
          >
            <IcMix size={15} />
            รวมเข้าไฟล์
          </button>
        </div>
      )}
    </div>
  );
}
