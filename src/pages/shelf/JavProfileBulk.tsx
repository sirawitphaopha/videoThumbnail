/* ดึงประวัตินักแสดงทุกคนจาก minnano-av (BUGS ข้อ 584.119 พี่กัน "เอาตามเธอ เเต่ไม่เอาบันทึกอัตโนมัต มันต้องมี popup ขึ้นมาเหมือนหน้าดึงต่างๆ")
   โปรแกรมพาหน้าต่างเว็บไปหน้าของแต่ละคนเอง เว้นคนละราว 6 วินาที อ่านแล้วขึ้นในตาราง ยังไม่บันทึก
   ติ๊กเลือกคนที่จะบันทึก คนที่ตัวอ่านคานะยืนยันว่าชื่อตรงติ๊กไว้ให้ก่อน ที่เหลือพี่กันดูเอง แล้วกดบันทึก
   เจอหลายคนชื่อคล้ายกันไม่เลือกให้ ขึ้นปุ่มให้กดดึงทีละคนเอง · ติดด่าน Cloudflare หยุดรอให้ผ่านด่านในหน้าต่างเว็บก่อน */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { IcDownload } from "../../components/icons";
import { seen } from "../../components/Say";
import { PROFILES_CHANGED, useActressProfiles } from "../../lib/actressProfiles";
import { thumbUrl, type JavMeta } from "../../lib/api";
import { getActressPhoto, reloadJavMeta } from "../../lib/javMeta";
import { openProfileReview } from "../../lib/profileReview";
import { useSettings } from "../../lib/settings";
import JavBulkActions from "./JavBulkActions";
import JavBulkAskClose from "./JavBulkAskClose";
import JavBulkRow from "./JavBulkRow";
import { EMPTY, canFetch, flip, type Row } from "./profileBulkRows";
import { saveBulk } from "./profileSave";
import { namesOf, oldNamesOf, type Key } from "./profileFields";
import { useBulkRun } from "./useBulkRun";

/** ปุ่มบนหน้านักแสดง ข้างปุ่มดึงรูป · เลขคือคนที่ยังไม่มีประวัติ */
export function FetchAllProfiles(p: { names: string[]; javMap: Record<string, JavMeta> }) {
  const all = useActressProfiles();
  const [dlg, setDlg] = useState(false);
  const todo = p.names.filter((n) => !all[n.trim()]);
  const why = todo.length ? undefined : "ทุกคนมีประวัติแล้ว ดึงใหม่ทีละคนได้ที่แผงของคนนั้น";
  return (
    <>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? `ดึงประวัติจาก minnano-av ทีละคน ขึ้นให้เลือกก่อนบันทึก ยังไม่มีประวัติ ${todo.length} คน`}
        onClick={() => {
          if (!why) setDlg(true);
        }}
        data-jav-prof-all
      >
        <IcDownload size={14} />
        ดึงประวัตินักแสดง ({todo.length})
      </button>
      {dlg && <BulkDialog names={todo} javMap={p.javMap} onClose={() => setDlg(false)} />}
    </>
  );
}

function BulkDialog(p: { names: string[]; javMap: Record<string, JavMeta>; onClose: () => void }) {
  const { settings, update } = useSettings();
  const { rows, setRows, set, running, run, halt, say, said } = useBulkRun(() =>
    p.names.map<Row>((n) => {
      const want = namesOf(n, p.javMap)[0] ?? n;
      return { name: n, want, old: oldNamesOf(n, p.javMap, want), state: "wait", go: true, pick: false };
    }),
  );
  const [saving, setSaving] = useState(false);
  const [askClose, setAskClose] = useState(false);
  const picked = rows.filter((r) => r.pick && r.profile);

  const save = async () => {
    // ค่าตั้งยังโหลดไม่เสร็จ บันทึกแล้วรูปกับคนที่ชอบของทุกคนถูกเขียนเป็นค่าว่าง ไม่ทำ (BUGS ข้อ 584.239 841.1)
    if (!settings) {
      say({ kind: "bad", title: "ยังบันทึกประวัติไม่ได้", detail: "โปรแกรมกำลังโหลดค่าตั้ง รอสักครู่แล้วกดบันทึกอีกครั้ง" });
      return;
    }
    setSaving(true);
    try {
      const { cur, fixed, films, got, setMain } = await saveBulk(picked, settings);
      await update({ javActressPhotos: cur.photos, javFavActresses: cur.favs });
      if (films) await reloadJavMeta();
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      say({
        kind: "ok",
        title: `บันทึกประวัติแล้ว ${picked.length} คน`,
        detail:
          [
            got ? `เก็บรูป ${got} คน ตั้งเป็นรูปหลัก ${setMain} คน` : "",
            fixed ? `เรียงชื่อนามสกุลก่อน ${fixed} คน แก้ ${films} เรื่อง` : "",
          ]
            .filter(Boolean)
            .join("  ") || undefined,
      });
      await seen();
      p.onClose();
    } catch (e) {
      say({ kind: "bad", title: "บันทึกประวัติไม่สำเร็จ", detail: String(e) });
    } finally {
      setSaving(false);
    }
  };
  const close = () => {
    halt();
    if (picked.length) setAskClose(true);
    else p.onClose();
  };
  const started = rows.some((r) => r.state !== "wait");
  // ไม่เหลือคนที่ต้องดึง ปุ่มเริ่มกลายเป็น ดึงครบแล้ว กดไม่ได้ (BUGS ข้อ 584.181)
  const pending = rows.filter(canFetch);
  const goCount = pending.filter((r) => r.go).length;
  const done = !pending.length;
  const allGo = pending.length > 0 && goCount === pending.length;
  const setAllGo = (v: boolean) => setRows((all) => all.map((x) => (canFetch(x) ? { ...x, go: v } : x)));

  // ความสูงคงที่ คนเดียวก็หน้าต่างใหญ่เท่าตอนหลายคน คนเยอะเลื่อนในหน้าต่าง (BUGS ข้อ 584.237 พี่กัน "แถบดึงนี้ ขอคงเดิม คืออันใหญ่")
  return (
    <Dialog
      open
      onClose={close}
      title={`ดึงประวัตินักแสดง ${rows.length} คน`}
      said={said}
      width={860}
      height="min(720px, 88vh)"
      splitActions
      actions={
        <JavBulkActions
          running={running}
          saving={saving}
          done={done}
          started={started}
          goCount={goCount}
          picked={picked.length}
          onClose={close}
          onStop={halt}
          onRun={() => void run()}
          onSave={() => void save()}
        />
      }
    >
      <div style={{ display: "grid", gap: 10, textAlign: "left" }} data-jav-prof-bulk>
        <div className="small" style={{ color: "var(--txt2)" }}>
          โปรแกรมเปิดหน้าของแต่ละคนในหน้าต่างเว็บเอง คนละราว 6 วินาที ครั้งแรกถ้าติดด่าน Cloudflare ผ่านด่านในหน้าต่างเว็บก่อน
          ยังไม่บันทึกจนกว่าจะกดบันทึก คนที่ชื่อตรงติ๊กไว้ให้ก่อน
        </div>
        <table className="sitehealth-table javprof-bulk">
          {/* ความกว้างคอลัมน์ตายตัว ก่อนกับหลังดึงไม่เลื่อนที่ ช่องข้อมูลรับที่เหลือ (BUGS ข้อ 584.206) */}
          <colgroup>
            <col className="jpb-c-check" />
            <col className="jpb-c-photo" />
            <col className="jpb-c-name" />
            <col className="jpb-c-res" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>
                {pending.length > 0 && !running && (
                  <input
                    type="checkbox"
                    checked={allGo}
                    onChange={(e) => setAllGo(e.target.checked)}
                    aria-label="เลือกดึงทุกคนที่ยังไม่ได้ดึง"
                    title={allGo ? "เอาติ๊กออกทุกคน" : "เลือกดึงทุกคน"}
                    data-jav-prof-goall
                  />
                )}
              </th>
              <th />
              <th>นักแสดง</th>
              <th>ผล</th>
              <th>ข้อมูลที่อ่านได้</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <JavBulkRow
                key={i}
                r={r}
                photo={thumbUrl(getActressPhoto(settings?.javActressPhotos, r.name) ?? null)}
                onGo={(v) => set(i, { go: v })}
                onPick={(v) => set(i, { pick: v })}
                onFlip={() => set(i, { order: r.order ? undefined : flip(r.name), pick: true })}
                onDetail={() => {
                  if (r.profile)
                    openProfileReview(r.name, r.profile, true, { keys: r.keys, photo: r.photo }, (x) =>
                      set(i, { keys: x.keys as Key[], photo: x.photo }),
                    );
                }}
                onRefetch={() => {
                  if (!running) void run(i, r.chosen);
                }}
                onChoose={(url) => {
                  if (!running) void run(i, url);
                }}
                onClear={() => set(i, { ...EMPTY, state: "wait", go: false })}
                busy={running}
              />
            ))}
          </tbody>
        </table>
      </div>
      {askClose && (
        <JavBulkAskClose
          picked={picked}
          onBack={() => setAskClose(false)}
          onDiscard={() => {
            setAskClose(false);
            p.onClose();
          }}
          onSave={() => {
            setAskClose(false);
            void save();
          }}
        />
      )}
    </Dialog>
  );
}
