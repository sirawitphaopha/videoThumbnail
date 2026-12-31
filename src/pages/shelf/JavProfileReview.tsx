/* หน้าต่างตรวจประวัตินักแสดงที่อ่านจากหน้าต่างเว็บ ให้อ่านและเลือกช่องก่อนบันทึก
   (BUGS ข้อ 584.123 พี่กัน "พอกดอ่านเเล้ว ข้อมูลจะขึ้นเป็น popup ให้เราอ่านเเละเลือกก่อน")
   เปิดได้สองทาง ปุ่มอ่านประวัตินักแสดงในแถบบนของหน้าต่างเว็บ (เหตุการณ์ Tauri) กับปุ่มในแผงนักแสดง (เหตุการณ์หน้าเว็บพร้อมชื่อคน)
   ช่องที่ไม่ติ๊กคงค่าที่บันทึกไว้เดิม ไม่ลบทิ้ง · วางที่ App ทำงานได้ทุกหน้า */
import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { IbSave, IcClose } from "../../components/icons";
import { SayBox, seen, useSay } from "../../components/Say";
import { PROFILES_CHANGED } from "../../lib/actressProfiles";
import { javApi, type ActressProfile } from "../../lib/api";
import { actressLabel, reloadJavMeta, useJavMeta } from "../../lib/javMeta";
import { EV_PROFILE_READ, PROFILE_REVIEW, type ViewPick } from "../../lib/profileReview";
import { useSettings } from "../../lib/settings";
import { useDailySiteHealth } from "../../lib/siteHealth";
import JavProfileKana from "./JavProfileKana";
import JavProfilePhotoRow from "./JavProfilePhotoRow";
import { KEYS, LABEL, show, type Key } from "./profileFields";
import { saveProfile } from "./profileSave";

export default function JavProfileReview() {
  // ทดสอบเว็บดึงข้อมูลวันละครั้งเบื้องหลัง วางคู่กันที่ App ทำงานได้ทุกหน้า (BUGS ข้อ 584.130)
  useDailySiteHealth();
  const { say, said, hush } = useSay();
  const jav = useJavMeta();
  const { settings, update } = useSettings();
  const [got, setGot] = useState<ActressProfile | null>(null);
  const [who, setWho] = useState("");
  const [on, setOn] = useState<Set<Key>>(new Set(KEYS));
  // ประวัติที่บันทึกไว้เดิมทุกคน ค่าของคนที่เลือกขึ้นเทียบข้างค่าใหม่
  const [saved, setSaved] = useState<Record<string, ActressProfile>>({});
  const old = who ? saved[who] : undefined;
  // ตัวตรวจไม่มั่นใจ ผู้ใช้กดสลับนามสกุลเอง (BUGS ข้อ 584.190)
  const [flipOn, setFlipOn] = useState(false);
  // เก็บรูปโปรไฟล์ไหม ตั้งต้นติ๊กเมื่ออ่านได้รูป (BUGS ข้อ 584.213)
  const [photoOn, setPhotoOn] = useState(true);
  // เปิดไว้ดูอย่างเดียว เหลือปุ่มปิด (BUGS ข้อ 584.234.1)
  const [view, setView] = useState(false);
  // แบบดูอย่างเดียว ช่องที่ติ๊กส่งกลับไปหน้าต่างดึงรวม ใช้ตอนกดบันทึกที่นั่น (BUGS ข้อ 584.234.2 พี่กัน "มันต้องติ๊กได้")
  const onPick = useRef<((p: Required<ViewPick>) => void) | undefined>(undefined);
  const names = useMemo(
    () =>
      [
        ...new Set(
          Object.values(jav.map)
            .flatMap((m) => (m.actresses ?? []).map((a) => actressLabel(a)))
            .filter(Boolean),
        ),
      ].sort(),
    [jav.map],
  );

  useEffect(() => {
    const open = async (
      preset?: string,
      given?: ActressProfile,
      viewOnly = false,
      pick?: ViewPick,
      picked?: (p: Required<ViewPick>) => void,
    ) => {
      setView(viewOnly);
      onPick.current = viewOnly ? picked : undefined;
      try {
        const p = given ?? (await javApi.actressProfileRead());
        const match = preset ? [preset] : await javApi.actressProfileMatch(p, names).catch(() => [] as string[]);
        setWho(preset ?? match[0] ?? "");
        const have = KEYS.filter((k) => show(p, k));
        setOn(new Set(viewOnly && pick?.keys ? have.filter((k) => pick.keys?.includes(k)) : have));
        setPhotoOn(!!p.photo && !(viewOnly && pick?.photo === false));
        setFlipOn(false);
        setSaved(await javApi.actressProfiles().catch(() => ({})));
        setGot(p);
      } catch (e) {
        say({ kind: "bad", title: "อ่านประวัติจากหน้าต่างเว็บไม่สำเร็จ", detail: String(e) });
      }
    };
    const un = listen(EV_PROFILE_READ, () => void open());
    const onWin = (e: Event) => {
      const d = (
        e as CustomEvent<{
          name?: string;
          profile?: ActressProfile;
          view?: boolean;
          pick?: ViewPick;
          onPick?: (p: Required<ViewPick>) => void;
        }>
      ).detail;
      void open(d?.name, d?.profile, !!d?.view, d?.pick, d?.onPick);
    };
    window.addEventListener(PROFILE_REVIEW, onWin);
    return () => {
      void un.then((f) => f());
      window.removeEventListener(PROFILE_REVIEW, onWin);
    };
  }, [names, say]);

  // ติ๊กเปลี่ยนเมื่อไหร่ส่งกลับทันที ปิดหน้าต่างแล้วค่าอยู่ในแถวของหน้าต่างดึงรวม
  useEffect(() => {
    if (got && view) onPick.current?.({ keys: [...on], photo: photoOn });
  }, [on, photoOn, got, view]);

  if (!got) return <SayBox said={said} title="ประวัตินักแสดง" onClose={hush} />;
  const rows = KEYS.filter((k) => show(got, k));
  const save = async () => {
    // ค่าตั้งยังโหลดไม่เสร็จ บันทึกแล้วรูปกับคนที่ชอบของทุกคนถูกเขียนเป็นค่าว่าง ไม่ทำ (BUGS ข้อ 584.239 841.1)
    if (!settings) {
      say({ kind: "bad", title: "ยังบันทึกประวัติไม่ได้", detail: "โปรแกรมกำลังโหลดค่าตั้ง รอสักครู่แล้วกดบันทึกอีกครั้ง" });
      return;
    }
    try {
      const { key, cur, films, swapped, photoMsg } = await saveProfile({ who, got, on, flipOn, photoOn }, settings);
      await update({ javActressPhotos: cur.photos, javFavActresses: cur.favs });
      if (films) await reloadJavMeta();
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
      say({
        kind: "ok",
        title: `บันทึกประวัติของ ${key} แล้ว`,
        detail: [`${on.size} ช่อง`, photoMsg, swapped ? `เรียงชื่อนามสกุลก่อน แก้ ${films} เรื่อง` : ""]
          .filter(Boolean)
          .join("  "),
      });
      await seen();
      setGot(null);
    } catch (e) {
      say({ kind: "bad", title: "บันทึกประวัติไม่สำเร็จ", detail: String(e) });
    }
  };
  const picks = on.size + (photoOn && got.photo ? 1 : 0);
  const why = !who ? "เลือกนักแสดงในคลังที่จะบันทึกลงก่อน" : picks === 0 ? "ยังไม่ได้ติ๊กช่องไหน" : undefined;
  return (
    <Dialog
      open
      onClose={() => setGot(null)}
      title={`ประวัติจาก minnano-av ${got.kanji}${got.roman ? ` (${got.roman})` : ""}`}
      width={560}
      said={said}
      actions={
        view ? (
          <button type="button" className="btn btn-ghost" onClick={() => setGot(null)} data-profile-close>
            <IcClose size={12} />
            ปิด
          </button>
        ) : (
          <>
            <button
              type="button"
              className={"btn " + (why ? "btn-wait" : "btn-main")}
              aria-disabled={!!why || undefined}
              title={why ?? "บันทึกช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม"}
              onClick={() => {
                if (!why) void save();
              }}
              data-profile-save
            >
              <IbSave size={13} />
              บันทึก ({picks} ช่อง)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setGot(null)} data-profile-cancel>
              <IcClose size={12} />
              ไม่บันทึก
            </button>
          </>
        )
      }
    >
      <div className="jprof-who" data-profile-who>
        <span>บันทึกลงนักแสดง</span>
        <Dropdown
          label="นักแสดงที่จะบันทึกลง"
          search
          hint="ค้นชื่อนักแสดง"
          value={who}
          onChange={(n) => {
            setWho(n);
            setFlipOn(false);
          }}
          options={[{ value: "", label: "เลือกนักแสดง" }, ...names.map((n) => ({ value: n, label: n }))]}
        />
      </div>
      {/* ตัวอ่านจากเว็บ ใช้ตรวจชื่อโรมันในคลังว่าสะกดเฮปเบิร์นถูกและนามสกุลก่อนจริง (BUGS ข้อ 584.133.1) */}
      {got.kana && <JavProfileKana who={who} got={got} flipOn={flipOn} onFlip={() => setFlipOn((x) => !x)} />}
      <div className="jprof-list" data-profile-list>
        {got.photo && <JavProfilePhotoRow url={got.photo} on={photoOn} onToggle={() => setPhotoOn((x) => !x)} />}
        {rows.map((k) => {
          const was = old ? show(old, k) : "";
          const now = show(got, k);
          return (
            <label key={k} className={"jprof-row" + (on.has(k) ? " on" : "")} data-profile-row={k}>
              <input
                type="checkbox"
                checked={on.has(k)}
                onChange={() =>
                  setOn((s) => {
                    const n = new Set(s);
                    if (n.has(k)) n.delete(k);
                    else n.add(k);
                    return n;
                  })
                }
              />
              <span className="jprof-k">{LABEL[k]}</span>
              <span className="jprof-v">
                {now}
                {was && was !== now && (
                  <span className="jprof-was" title="ค่าที่บันทึกไว้เดิม">
                    {" "}
                    เดิม {was}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </Dialog>
  );
}
