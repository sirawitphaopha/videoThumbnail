/* แถบบนของหน้าต่างตั้งค่าละเอียด ตัวเข้ารหัส ค้นหา ดูเฉพาะที่แก้ และสวิตช์ Show Advanced Settings กับห้าแท็บ (BUGS ข้อ 1075 · รายงานข้อ 15.1)
   เข้ารหัสด้วยตัวที่แนบหรือตัวที่เพิ่มเอง อยู่ท้ายแถวแท็บ เปลี่ยนแล้วค่าที่ปรับได้ในแท็บข้างล่างเปลี่ยนตาม (แผน encode ชั้น 3.2) */
import Dropdown from "../../../components/Dropdown";
import type { DdOption } from "../../../components/dropdown/types";
import { IbBack, IbNext, IcFilter, IcInfo, IcRefresh } from "../../../components/icons";
import { IcUpscale } from "../../../components/icons/encode";
import { IcCodec } from "../../../components/icons/guide";
import InfoTip from "../../../components/InfoTip";
import SearchBox from "../../../components/SearchBox";
import { Switch } from "../../../components/ui";
import type { EncodeCodec, EncodeGpu, EncodeTable } from "../../../lib/api";
import { gpuWhy, tryGpu, useGpu } from "../../../lib/encode/gpu";
import { readyExes } from "../../../lib/encode/labValues";
import { tip } from "../../../lib/tips";
import ExePick from "../exe/ExePick";
import LabOpen from "../lab/LabOpen";
import { TAB } from "./advMarks";
import type { Adv } from "./useAdv";
import { TABS } from "./useAdvFind";

const codecMark = (c: EncodeCodec) => (c.hardware ? <IcUpscale size={14} /> : <IcCodec size={14} />);

/** ตัวที่เครื่องนี้ใช้ไม่ได้ยังเห็นในรายการ เหตุผลอยู่ท้ายแถว */
function codecOptions(table: EncodeTable, gpu: EncodeGpu[] | null, now: string): DdOption<string>[] {
  return table.codecs.map((c) => {
    const why = c.hardware ? gpuWhy(gpu, c.id) : null;
    return {
      value: c.id,
      label: c.label,
      group: c.hardware ? "การ์ดจอ" : c.id === "copy" ? "ไม่เข้ารหัสใหม่" : "ซีพียู",
      icon: codecMark(c),
      note: why ?? (c.hardware || (c.label.startsWith(c.format) ? undefined : c.format)),
      // ตัวที่เลือกอยู่แล้วไม่ต้องจาง ไม่งั้นเหตุผลสีขาวบนแถวที่เลือกอ่านไม่ออก
      off: c.id === now ? undefined : (why ?? undefined),
    };
  });
}

export function AdvTop({ adv, table }: { adv: Adv; table: EncodeTable }) {
  const { codec, find, setEncoder, changedAll } = adv,
    gpu = useGpu();
  return (
    <div className="adv-top">
      <span className="adv-codec" data-adv-codec>
        <Dropdown
          stretch
          portal
          search
          hint="พิมพ์ค้น เช่น av1 nvenc"
          label="ตัวเข้ารหัส"
          icon={codecMark(codec)}
          value={codec.id}
          options={codecOptions(table, gpu.list, codec.id)}
          onChange={(id) => {
            const c = table.codecs.find((x) => x.id === id);
            if (!c) return;
            setEncoder(c);
            find.search("");
          }}
        />
        <button
          type="button"
          className={"icon-btn" + (gpu.busy ? " busy" : "")}
          aria-label="ลองการ์ดจออีกครั้ง"
          title={gpu.busy ? "กำลังลองว่าการ์ดจอในเครื่องนี้ใช้ตัวไหนได้" : "ลองอีกครั้งว่าการ์ดจอในเครื่องนี้ใช้ตัวไหนได้"}
          aria-disabled={gpu.busy || undefined}
          onClick={() => void tryGpu(true)}
          data-adv-gpu
          data-busy={gpu.busy ? "" : undefined}
        >
          <IcRefresh size={15} />
        </button>
      </span>
      <span
        className="adv-search"
        data-adv-search
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          find.step(e.shiftKey ? -1 : 1);
        }}
      >
        <SearchBox
          width="100%"
          label="ค้นหาค่า"
          placeholder="ค้นชื่อค่าหรือความหมาย เช่น aq ฉากมืด"
          value={find.query}
          onChange={find.search}
          swapLabel={find.swapped}
        />
        <span className="adv-found" data-adv-find role="status">
          {find.query.trim() && (find.hits ? `${find.at + 1} จาก ${find.hits}` : "ไม่เจอ")}
        </span>
        {([-1, 1] as const).map((by) => (
          <button
            key={by}
            type="button"
            className="icon-btn"
            aria-label={by < 0 ? "ค่าก่อนหน้าที่ตรง" : "ค่าถัดไปที่ตรง"}
            title={by < 0 ? "ค่าก่อนหน้าที่ตรงกับคำค้น" : "ค่าถัดไปที่ตรงกับคำค้น"}
            aria-disabled={find.hits < 2 || undefined}
            onClick={() => find.step(by)}
            data-adv-find-step={by}
          >
            {by < 0 ? <IbBack size={14} /> : <IbNext size={14} />}
          </button>
        ))}
      </span>
      <button
        type="button"
        className={"btn btn-ghost btn-sm adv-only" + (find.only ? " on" : "")}
        aria-pressed={find.only}
        title={find.only ? "กลับไปดูทุกค่า" : "แสดงเฉพาะค่าที่ต่างจากชุด"}
        onClick={() => {
          const here = adv.changed(find.tab);
          // แท็บนี้ไม่มีที่แก้ ไปแท็บแรกที่มีให้เลย ไม่ขึ้นหน้าว่าง
          const other = TABS.find((t) => (find.full || t === "main") && adv.changed(t) > 0);
          if (!find.only && !here && other) find.setTab(other);
          find.setOnly(!find.only);
        }}
        data-adv-only
      >
        <IcFilter size={14} />
        เฉพาะที่แก้ <b>{changedAll}</b>
      </button>
      <span className="adv-full" data-adv-full>
        Show Advanced Settings
        <InfoTip title="Show Advanced Settings" tip={tip("encode.adv.full")} />
        <Switch on={find.full} label="Show Advanced Settings" onChange={find.setFull} />
      </span>
    </div>
  );
}

export function AdvTabs({ adv }: { adv: Adv }) {
  const { find, changed, states, data } = adv,
    shown = find.full && data ? TABS : TABS.slice(0, 1),
    hidden = states.filter((s) => s.changed && !shown.includes(s.field.tab)).length;
  return (
    <div className="adv-tabs" role="tablist" aria-label="หมวดของค่า">
      {shown.map((t) => {
        const { name, Mark } = TAB[t],
          n = changed(t);
        return (
          <button
            key={t}
            type="button"
            role="tab"
            className={"adv-tab" + (t === find.tab ? " on" : "")}
            aria-selected={t === find.tab}
            aria-label={n ? `${name} แก้แล้ว ${n} ค่า` : name}
            onClick={() => find.setTab(t)}
            data-adv-tab={t}
            data-count={n}
          >
            <Mark size={15} />
            {name}
            {n > 0 && <b className="adv-n">{n}</b>}
          </button>
        );
      })}
      {!find.full && data && (
        <span className="adv-more" data-adv-hidden={hidden}>
          <IcInfo size={14} />
          {hidden
            ? `อีก ${hidden} ค่าที่แก้ไว้อยู่ในแท็บที่ซ่อน เปิด Show Advanced Settings เพื่อดู`
            : `${adv.codec.label} มีอีก ${states.filter((s) => s.field.tab !== "main").length} ค่า เปิด Show Advanced Settings เพื่อปรับ`}
        </span>
      )}
      {find.full && !data && adv.rows.length > 0 && (
        <span className="adv-more">
          <IcInfo size={14} />
          {adv.codec.label} มีแค่แท็บ Main ค่าอื่นพิมพ์เพิ่มเองได้ข้างล่าง
        </span>
      )}
      <ExePick codec={adv.codec.id} id={adv.exe.id} onChange={adv.setExe} data-adv-exe="" />
      {readyExes(adv.exe.all).length > 1 && (
        <LabOpen
          field="exe"
          off={adv.job ? null : "เพิ่มไฟล์เข้าคิวก่อน จึงเทียบสองรุ่นได้"}
          onOpen={() => adv.setOver({ kind: "lab", field: null })}
        />
      )}
    </div>
  );
}
