/* ชิปแท็กในแผงรายละเอียดหนังของคลังหนังผู้ใหญ่ (BUGS ข้อ 584.145 584.149 · แผน docs/PLAN-2026-12-15-รวมแท็ก.md)
   ชื่อกลุ่มที่รวมไว้ ชี้แล้วเห็นความหมายกับคำเดิมของเว็บ · แท็กที่ใส่เองสีต่าง · แท็กที่ซ่อนทั้งคลังจาง
   แท็กที่แนะนำจากชื่อเรื่องญี่ปุ่นเป็นป้ายจาง กดทีเดียวใส่ · คลิกขวา กรอง รวมเข้ากลุ่ม ซ่อนทั้งคลัง ซ่อนเฉพาะเรื่อง เอาที่ใส่เองออก */
import { useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { IbEraser, IbEye, IbTick, IcClose, IcPlus, IcSearch } from "../../components/icons";
import type { JavMeta } from "../../lib/api";
import { L } from "../../lib/ctxLabels";
import { useSettings } from "../../lib/settings";
import {
  EMPTY_TAGS,
  catLabel,
  catOrder,
  normTag,
  suggestTags,
  tagConfig,
  tagViews,
  withGroup,
  withHiddenFor,
  withManual,
  withWord,
  groupOf,
  type JavTags,
  type TagView,
} from "../../lib/tagGroups";
import JavTagPick from "./JavTagPick";

export default function JavTagChips(p: { meta: JavMeta; active?: string; onFilterTag?: (tag: string) => void }) {
  const { update } = useSettings();
  const [ctx, setCtx] = useState<{ v: TagView; x: number; y: number } | null>(null);
  const [merge, setMerge] = useState<TagView | null>(null);
  const [pick, setPick] = useState(false);
  const code = p.meta.code?.trim() ?? "";
  const views = tagViews(p.meta.tags, code);
  const shown = views.filter((v) => !v.off);
  const tips = suggestTags(p.meta.titleOrig, views);
  const save = (t: JavTags) => void update({ javTags: t });
  const cfg = () => tagConfig() ?? EMPTY_TAGS;
  const noCode = code ? null : "เรื่องนี้ยังไม่มีรหัส ใส่แท็กเองไม่ได้ แท็กที่ใส่เองผูกกับรหัสหนัง";

  const tipOf = (v: TagView) =>
    [
      v.meaning,
      v.manual ? "ใส่เอง" : `จากเว็บ ${v.web.join(", ")}`,
      v.hidden ? "ซ่อนจากตัวกรองทั้งคลัง" : "",
      p.active === v.name ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะแท็กนี้ คลิกขวาดูเพิ่ม",
    ]
      .filter(Boolean)
      .join("\n");

  const hideAll = (v: TagView) => {
    const g = groupOf(v.name);
    save(
      withGroup(
        cfg(),
        g?.name ?? v.name,
        g ? { ...g, hidden: !g.hidden } : { name: v.name, meaning: "", words: [], hidden: true, hints: [] },
      ),
    );
  };

  // แท็กเรื่องคุณภาพ (กลุ่มที่ซ่อนจากตัวกรอง เช่น Hi-Def 4K Featured Actress) ซ่อนตามสวิตช์ในหน้าตั้งค่า ค่าเริ่มต้นซ่อน
  // ปุ่มบนกรอบเปิดดูชั่วคราวเฉพาะเรื่องนี้ ไม่เปลี่ยนค่าตั้ง เปลี่ยนเรื่องแล้วกลับตามสวิตช์ (BUGS ข้อ 584.172 · ข้อ 584.159 เดิมปุ่มบันทึกค่าตั้ง)
  const [peek, setPeek] = useState<boolean | null>(null);
  const hideQ = peek ?? !tagConfig().qualityShown;
  const qN = shown.filter((v) => v.hidden).length;
  const list = hideQ ? shown.filter((v) => !v.hidden) : shown;

  return (
    <div className="javtagbox" data-jav-tagbox>
      <div className="javtagbox-head">
        <span>แท็ก ({list.length})</span>
        <button
          type="button"
          className={"btn btn-ghost btn-sm javtagbox-q" + (hideQ ? " on" : "")}
          aria-pressed={hideQ}
          title={
            hideQ
              ? `ดูแท็กเรื่องคุณภาพที่ซ่อนไว้ ${qN} แท็ก เช่น Hi-Def 4K เฉพาะตอนนี้ ค่าเริ่มต้นตั้งที่หน้าตั้งค่า`
              : "ซ่อนแท็กเรื่องคุณภาพของเรื่องนี้ ค่าเริ่มต้นตั้งที่หน้าตั้งค่า"
          }
          onClick={() => setPeek(!hideQ)}
          data-jav-tag-hideq
        >
          <IbEye size={13} />
          {/* ข้อความสองสถานะซ้อนช่องเดียวกัน ปุ่มกว้างเท่าข้อความที่ยาวกว่าเสมอ ไม่ตั้งความกว้างตายตัว (BUGS ข้อ 584.167 พี่กัน "ยาวเท่ากัน") */}
          <span className="javtagbox-qlbl">
            <span aria-hidden={hideQ || undefined} className={hideQ ? "off" : ""}>
              ซ่อนแท็กคุณภาพ
            </span>
            <span aria-hidden={!hideQ || undefined} className={hideQ ? "" : "off"}>
              แสดงแท็กคุณภาพ ({qN})
            </span>
          </span>
        </button>
      </div>
      <div className="javchips">
        {list.map((v) => (
          <button
            key={v.name}
            type="button"
            className={
              "javchip" + (v.manual ? " mine" : "") + (v.hidden ? " dim" : "") + (p.active === v.name ? " on" : "")
            }
            style={{ cursor: "pointer" }}
            aria-pressed={p.active === v.name}
            title={tipOf(v)}
            onClick={() => p.onFilterTag?.(v.name)}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtx({ v, x: e.clientX, y: e.clientY });
            }}
            data-jav-chip-tag={v.name}
          >
            #{v.name}
          </button>
        ))}
        {/* แท็กแนะนำจากชื่อเรื่องญี่ปุ่น กดแล้วเป็นแท็กที่ใส่เอง (BUGS ข้อ 584.149 พี่กัน "เเต่ต้องดูจากชื่อญี่ปุ่น") */}
        {code &&
          tips.map((g) => (
            <button
              key={"tip-" + g.name}
              type="button"
              className="javchip suggest"
              title={`ชื่อเรื่องญี่ปุ่นมีคำของแท็กนี้${g.meaning ? `\n${g.meaning}` : ""}\nกดเพื่อใส่แท็กนี้ให้เรื่องนี้`}
              onClick={() => save(withManual(cfg(), code, g.name, true))}
              data-jav-chip-tip={g.name}
            >
              + {g.name}
            </button>
          ))}
        <button
          type="button"
          className={"javchip add" + (noCode ? " off" : "")}
          aria-disabled={!!noCode || undefined}
          title={noCode ?? "เลือกแท็กของเรื่องนี้ ใส่เพิ่มหรือซ่อนแท็กของเว็บ"}
          onClick={() => {
            if (!noCode) setPick(true);
          }}
          data-jav-tag-add
        >
          <IcPlus size={11} />
          แท็ก
        </button>
      </div>

      {ctx && (
        <CtxMenu
          menu="javTag"
          title={`#${ctx.v.name}`}
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          groups={[
            [
              {
                id: "filter",
                label: p.active === ctx.v.name ? L("tagUnfilter") : L("tagFilter"),
                icon: <IcSearch size={15} />,
                run: () => p.onFilterTag?.(ctx.v.name),
              },
              { id: "merge", label: L("tagMerge"), icon: <IbTick size={15} />, run: () => setMerge(ctx.v) },
            ],
            [
              {
                id: "hideAll",
                label: ctx.v.hidden ? L("tagShowAll") : L("tagHideAll"),
                icon: <IbEraser size={15} />,
                run: () => hideAll(ctx.v),
              },
              ...(ctx.v.manual
                ? [
                    {
                      id: "removeMine",
                      label: L("tagRemoveMine"),
                      icon: <IcClose size={13} />,
                      why: noCode,
                      run: () => save(withManual(cfg(), code, ctx.v.name, false)),
                    },
                  ]
                : [
                    {
                      id: "hideHere",
                      label: L("tagHideHere"),
                      icon: <IcClose size={13} />,
                      why: noCode,
                      run: () => save(withHiddenFor(cfg(), code, ctx.v.name, true)),
                    },
                  ]),
            ],
          ]}
        />
      )}
      {merge && (
        <JavTagMerge
          v={merge}
          onClose={() => setMerge(null)}
          onPick={(to) => {
            let t = cfg();
            for (const w of merge.web.length ? merge.web : [merge.name]) t = withWord(t, w, to);
            save(t);
            setMerge(null);
          }}
        />
      )}
      {pick && code && <JavTagPick meta={p.meta} code={code} onClose={() => setPick(false)} />}
    </div>
  );
}

/** หน้าต่างรวมแท็กเข้ากลุ่ม เลือกกลุ่มที่มี หรือพิมพ์ชื่อกลุ่มใหม่ */
export function JavTagMerge(p: {
  v: TagView;
  onClose: () => void;
  onPick: (group: string) => void;
  newGroup?: () => void;
}) {
  const names = tagConfig()
    .groups.filter((g) => normTag(g.name) !== normTag(p.v.name))
    .sort((a, b) => catOrder(a.cat) - catOrder(b.cat) || a.name.localeCompare(b.name));
  const [to, setTo] = useState("");
  return (
    <Dialog
      open
      onClose={p.onClose}
      title={`รวม #${p.v.name} เข้ากับแท็กอื่น`}
      width={420}
      splitActions
      actions={
        <>
          <button
            type="button"
            className={"btn btn-sm " + (to ? "btn-main" : "btn-wait")}
            aria-disabled={!to || undefined}
            title={to ? undefined : "เลือกแท็กที่จะรวมเข้าก่อน"}
            onClick={() => {
              if (to) p.onPick(to);
            }}
            data-jav-tag-merge-ok
          >
            <IbTick size={14} />
            รวม
          </button>
          {p.newGroup && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={p.newGroup} data-jav-tag-merge-new>
              <IcPlus size={12} />
              ตั้งเป็นแท็กใหม่
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose}>
            <IcClose size={12} />
            ยกเลิก
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 10, textAlign: "left" }} data-jav-tag-merge>
        <div className="small" style={{ color: "var(--txt2)" }}>
          คำจากเว็บ {p.v.web.length ? p.v.web.join(", ") : p.v.name} จะนับเป็นแท็กที่เลือก ทุกเรื่องในคลัง ข้อมูลเว็บไม่เปลี่ยน
        </div>
        <Dropdown
          label="รวมเข้ากับ"
          search
          hint="ค้นชื่อแท็ก"
          value={to}
          onChange={setTo}
          options={[
            { value: "", label: "เลือกแท็ก" },
            ...names.map((g) => ({
              value: g.name,
              label: `#${g.name}`,
              hint: g.meaning || undefined,
              group: catLabel(g.cat),
            })),
          ]}
        />
      </div>
    </Dialog>
  );
}
