/* ช่องกรอกของหน้าต่างแก้ข้อมูลหนังผู้ใหญ่ (แยกจาก JavParts.tsx BUGS ข้อ 856) */
import DateInput from "../../components/DateInput";
import ThaiInput from "../../components/ThaiInput";
import { IcLike, IcSearch, LIKE_PINK } from "../../components/icons";
import { isFavActress, toggleFavActress } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import JavRefetchFields from "./JavRefetchFields";
import type { JavEditCtx } from "./useJavEdit";

export default function JavEditFields({ e: ed }: { e: JavEditCtx }) {
  const { p, f, put, parseFromName, applyGot } = ed;
  return (
    <div className="javform">
      <div className="javgrid2">
        <label className="javfld">
          <span>รหัสหนัง</span>
          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <ThaiInput
                className="jcode-in"
                label="รหัสหนัง"
                value={f.code}
                onChange={put("code")}
                placeholder="เช่น SSIS-001"
              />
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 40 }}
              title="แกะรหัสจากชื่อไฟล์"
              onClick={parseFromName}
            >
              <IcSearch size={13} />
              แกะรหัส
            </button>
          </div>
        </label>
        {/* ไม่ใช้ label ครอบ กดที่ว่างในปฏิทินแล้วช่องกรอกโดนกดตาม เด้งกลับเดือนเดิม (BUGS ข้อ 856) */}
        <div className="javfld">
          <span>วันวางขาย</span>
          <DateInput label="วันวางขาย" value={f.date} onChange={put("date")} />
        </div>
      </div>
      <label className="javfld">
        <span>ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)</span>
        <textarea
          className="javplot jt2"
          lang="ja"
          value={f.titleOrig}
          onChange={(e) => put("titleOrig")(e.target.value.replace(/\n/g, " "))}
          rows={2}
          spellCheck={false}
          aria-label="ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)"
          data-jav-title-orig
        />
      </label>
      <label className="javfld">
        <span>ชื่อเรื่องภาษาอังกฤษ</span>
        <textarea
          className="javplot jt2"
          value={f.titleEn}
          onChange={(e) => put("titleEn")(e.target.value.replace(/\n/g, " "))}
          rows={2}
          spellCheck={false}
          aria-label="ชื่อเรื่องภาษาอังกฤษ"
          data-jav-title-en-input
        />
      </label>
      <div className="javgrid2">
        <label className="javfld">
          <span>สตูดิโอ / ค่าย</span>
          <ThaiInput label="สตูดิโอ / ค่าย" value={f.studio} onChange={put("studio")} placeholder="เช่น S1 NO.1 STYLE" />
        </label>
        <label className="javfld">
          <span>ซีรีส์</span>
          <ThaiInput label="ซีรีส์" value={f.series} onChange={put("series")} />
        </label>
      </div>
      <div className="javgrid2">
        <label className="javfld">
          <span>นักแสดง (คั่นด้วยจุลภาค)</span>
          <ThaiInput
            label="นักแสดง (คั่นด้วยจุลภาค)"
            value={f.acts}
            onChange={put("acts")}
            placeholder="เช่น Aoi Sakura, Rin Fujimoto"
          />
        </label>
        <label className="javfld">
          <span>ผู้กำกับ</span>
          <ThaiInput label="ผู้กำกับ" value={f.director} onChange={put("director")} />
        </label>
      </div>
      <label className="javfld">
        <span>แท็ก (คั่นด้วยจุลภาค)</span>
        <ThaiInput
          label="แท็ก (คั่นด้วยจุลภาค)"
          value={f.tags}
          onChange={put("tags")}
          placeholder="เช่น เดี่ยว, ดราม่า, ซับไทย"
        />
      </label>
      {/* ช่องที่ .nfo แบบ Javinizer ใช้ Jellyfin ขึ้นเรื่องย่อ ความยาว คะแนน (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1) */}
      <div className="javgrid2" data-jav-nfo-fields>
        <label className="javfld">
          <span>ความยาว (นาที)</span>
          <ThaiInput label="ความยาว (นาที)" value={f.runtime} onChange={put("runtime")} placeholder="เช่น 120" />
        </label>
        <label className="javfld">
          <span>คะแนนเต็ม 10</span>
          <ThaiInput label="คะแนนเต็ม 10" value={f.rating} onChange={put("rating")} placeholder="เช่น 8.5" />
        </label>
      </div>
      {/* เรื่องย่อยาวหลายประโยค กล่องหลายบรรทัดอ่านได้ทั้งเรื่อง (BUGS ข้อ 583.2 · เดิมช่องบรรทัดเดียวเห็นแค่ต้นเรื่อง) */}
      <label className="javfld">
        <span>เรื่องย่อ</span>
        <textarea
          className="javplot"
          value={f.plot}
          onChange={(e) => put("plot")(e.target.value)}
          rows={4}
          spellCheck={false}
          aria-label="เรื่องย่อ"
          data-jav-plot
        />
      </label>
      <JavRefetchFields movieId={p.m.id} code={f.code} onGot={applyGot} />
      <LikeRow acts={f.acts} />
    </div>
  );
}

/** หัวใจของนักแสดงทุกคนที่พิมพ์ในช่อง */
function LikeRow({ acts }: { acts: string }) {
  const { settings, update } = useSettings();
  const favs = settings?.javFavActresses ?? [];
  if (!acts.trim()) return null;
  return (
    <div className="javchips" style={{ alignItems: "center" }}>
      <span className="small" style={{ color: "var(--txt2)" }}>
        กดหัวใจนักแสดงที่ชอบ:
      </span>
      {acts
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => {
          const fav = isFavActress(favs, name);
          return (
            <button
              key={name}
              type="button"
              className={"javchip act" + (fav ? " fav" : "")}
              style={{ gap: 5 }}
              onClick={() => void update({ javFavActresses: toggleFavActress(favs, name) })}
            >
              <IcLike size={12} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
              {name}
            </button>
          );
        })}
    </div>
  );
}
