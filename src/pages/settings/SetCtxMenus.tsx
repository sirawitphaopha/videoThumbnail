/* หัวข้อเมนูคลิกขวาในหน้าตั้งค่า (BUGS ข้อ 164.5 · พี่กันสั่ง "สร้างหน้าตั้งค่าเรื่องคลิกขวาด้วย ว่าอยากเพิ่มลดอะไร")
   ทุกเมนูในทะเบียน lib/ctxMenus.ts เรียงทีละเมนู บอกว่าคลิกขวาตรงไหน แล้วติ๊กข้อที่ให้ขึ้นในเมนู ติ๊กออกคือซ่อน
   เก็บในเครื่อง มีผลทันทีครั้งถัดไปที่คลิกขวา · ปุ่มกลับค่าตั้งต้นแสดงทุกข้อ
   ชื่อ ลำดับ และข้อย่อยในรายการติ๊ก มาจากชิ้นเมนูจริงที่วางเป็นตัวอย่างด้านขวา (BUGS ข้อ 286.4 พี่กันสั่ง "ก็ต้องชื่อเดียวกัน เเละเเตกย่อยด้วย")
   ข้อย่อยที่คงที่มีช่องติ๊กแตกลงใต้ข้อหลัก ข้อย่อยที่เปลี่ยนตามหนังแต่ละเรื่อง (แทร็ก บท โปรแกรมเล่นในเครื่อง) เป็นคำอธิบายแทน */
import SecCard from "./SecCard";
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { memo, useCallback, useState } from "react";
import { Phr, Seg } from "../../components/ui";
import { IcRefresh } from "../../components/icons";
import type { CtxItem } from "../../components/CtxMenu";
import {
  MENUS,
  isShown,
  itemsOf,
  lockOf,
  resetShown,
  setShown,
  useCtxHidden,
  useCtxSeen,
  type MenuDef,
  type MenuItemDef,
} from "../../lib/ctxMenus";
import type { SetOpen } from "./setCtx";
// ตัวอย่างเมนูข้างรายการติ๊ก (BUGS ข้อ 203.54)
import CtxPreview from "./CtxPreview";
// แท็บชื่อข้อ รวมชื่อข้อคลิกขวาทุกเมนูไว้จุดเดียว แก้ที่นี่ทุกเมนูเปลี่ยนตาม (BUGS ข้อ 491.4)
import CtxLabelsTab from "./CtxLabelsTab";

/** ข้อย่อยที่เปลี่ยนตามหนังหรือเครื่อง ซ่อนทีละตัวไม่ได้ · ปิดเสียง ปิดซับ โปรแกรมที่ตั้งไว้ คงที่ */
const dynamicSub = (id: string) =>
  /^(chapter|with):/.test(id) || /^(audio|sub):(?!0$)/.test(id) || /^outside:(?!default$)/.test(id);
const sigItem = (i: CtxItem): unknown => [i.id, i.label, i.sub?.map(sigItem)];
const sig = (g: CtxItem[][] | null) => JSON.stringify(g?.map((x) => x.map(sigItem)) ?? null);

function Check({
  menu,
  id,
  label,
  note,
  lock,
  children,
  sub,
}: {
  menu: string;
  id: string;
  label: string;
  note?: string;
  lock: string | null;
  children?: React.ReactNode;
  sub?: boolean;
}) {
  const on = isShown(menu, id);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-disabled={lock ? true : undefined}
      title={lock ? `ซ่อนข้อนี้ไม่ได้ ${lock}` : undefined}
      className={"chk ctxchk" + (lock ? " lock" : "") + (sub ? " ctxsubchk" : "")}
      onClick={() => {
        if (!lock) setShown(menu, id, !on);
      }}
      data-ctxitem={`${menu}:${id}`}
    >
      <span className={"box" + (on ? " on" : "")} aria-hidden="true">
        {on && (
          <Swap
            L={LuCheck}
            c={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            }
          />
        )}
      </span>
      <span className="ctxlbl">
        <span>
          {label}
          {note && <span className="ctxnote-in"> {note}</span>}
        </span>
        {children}
      </span>
    </button>
  );
}

/** ข้อย่อยคงที่แตกเป็นช่องติ๊กทุกชั้นตามเมนูจริง เช่น บันทึกเป็น JPG แตกคุณภาพต่ออีกชั้น (BUGS ข้อ 286.5 พี่กันสั่ง "อันนี้มีย่อยลงไปอีก ก็เอามาด้วย") */
function SubChecks({ menu, parent, subs }: { menu: string; parent: string; subs: CtxItem[] }) {
  const fixed = subs.filter((s) => !dynamicSub(s.id));
  if (!fixed.length) return null;
  return (
    <div className="ctxsubchks" data-ctxsubchks={parent}>
      {fixed.map((s) => (
        <div key={s.id} className="ctxcell">
          <Check menu={menu} id={s.id} label={s.label} lock={null} sub />
          {s.sub?.length ? <SubChecks menu={menu} parent={s.id} subs={s.sub} /> : null}
        </div>
      ))}
    </div>
  );
}

/** hidden กับ seen คือค่าที่เมนูนี้อ่านจากทะเบียนกลาง ส่งเข้ามาให้รู้ว่าเปลี่ยน · ไม่เปลี่ยนไม่คิดใหม่ มีเกือบยี่สิบเมนู (BUGS ข้อ 693.2) */
const MenuSet = memo(function MenuSet({ m }: { m: MenuDef; hidden: unknown; seen: unknown }) {
  const [real, setReal] = useState<CtxItem[][] | null>(null);
  const report = useCallback((g: CtxItem[][]) => setReal((p) => (sig(p) === sig(g) ? p : g)), []);
  const reg = itemsOf(m);
  const regOf = (id: string): MenuItemDef | undefined => reg.find((x) => x.id === id);
  // ข้อจากเมนูจริงตามลำดับ ข้อในทะเบียนที่เมนูตัวอย่างไม่มีต่อท้าย
  const top: { id: string; label: string; sub?: CtxItem[] }[] = real
    ? real.flat().filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i)
    : reg;
  const rest = real ? reg.filter((r) => !top.some((x) => x.id === r.id)) : [];
  return (
    <div className="ctxset" data-ctxset={m.id}>
      <div className="imghead">{m.title}</div>
      <div className="small" style={{ marginBottom: 6 }}>
        <Phr>{m.where}</Phr>
      </div>
      <div className="ctxbody">
        <div className="ctxgrid">
          {[...top, ...rest].map((it) => {
            const r = regOf(it.id),
              lock = lockOf(m.id, it.id);
            const subs = (it as { sub?: CtxItem[] }).sub ?? [];
            const dyn = subs.some((s) => dynamicSub(s.id));
            return (
              <div key={it.id} className="ctxcell">
                <Check menu={m.id} id={it.id} label={it.label} note={r?.note} lock={lock}>
                  {dyn && r?.subs && (
                    <span className="ctxsubs small" data-ctxsubs>
                      {r.subs}
                    </span>
                  )}
                  {lock && (
                    <span className="ctxlock small" data-ctxlock>
                      ต้องมีไว้ ซ่อนไม่ได้
                    </span>
                  )}
                </Check>
                {/* ข้อย่อยคงที่ แตกลงเป็นช่องติ๊กใต้ข้อหลัก */}
                <SubChecks menu={m.id} parent={it.id} subs={subs} />
              </div>
            );
          })}
        </div>
        <CtxPreview m={m} report={report} />
      </div>
    </div>
  );
});

export default function SetCtxMenus({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  const hidden = useCtxHidden();
  const seen = useCtxSeen();
  const [tab, setTab] = useState<"show" | "names">("show");
  const none = Object.keys(hidden).length === 0;
  return (
    <SecCard id="ctxmenu" sec={sec}>
      <h3 style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <span>เมนูคลิกขวา</span>
        {tab === "show" && (
          <button
            type="button"
            className={"btn btn-sm " + (none ? "btn-wait" : "btn-ghost")}
            aria-disabled={none || undefined}
            title={none ? "แสดงทุกข้อของทุกเมนูอยู่แล้ว" : undefined}
            onClick={() => {
              if (!none) resetShown();
            }}
            data-ctx-reset
          >
            <IcRefresh size={15} />
            แสดงทุกข้อ
          </button>
        )}
      </h3>
      <div className="ctxtabs" data-ctxtabs>
        <Seg
          small
          label="แท็บเมนูคลิกขวา"
          value={tab}
          onChange={setTab}
          options={[
            { value: "show", label: "ซ่อนหรือแสดงข้อ" },
            { value: "names", label: "ชื่อข้อ" },
          ]}
        />
      </div>
      {tab === "show" ? (
        <>
          <div className="small" style={{ marginBottom: 6 }}>
            <Phr>ติ๊กข้อที่อยากให้ขึ้นในเมนู ติ๊กออกเพื่อซ่อน ส่วนข้อที่ทำไม่ได้กับเรื่องนั้นยังขึ้นจางพร้อมบอกเหตุผลเหมือนเดิม</Phr>
          </div>
          {MENUS.map((m) => (
            <MenuSet key={m.id} m={m} hidden={hidden} seen={seen} />
          ))}
        </>
      ) : sec === "ctxmenu" ? (
        <CtxLabelsTab />
      ) : null}
    </SecCard>
  );
}
