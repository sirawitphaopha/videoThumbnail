/* ค่าของหน้าต่างครอป แบบปก ค่ากรอบ สีขอบ ชนิดไฟล์ คุณภาพ ขนาดไฟล์จริงจากฝั่ง Rust ปุ่มใช้รูปนี้ และสลับช่องปกของหน้าจับคู่ปก
   แยกจาก CropDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useMemo, useRef, useState } from "react";
import { posterApi, type CropTarget, type Geometry, type PosterInfo, type RenderInfo } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import {
  PADS,
  START,
  layout,
  fitInside,
  fitsSlot,
  freeRatio,
  fromGeo,
  slotRatio,
  type CropChoice,
  type View,
} from "./cropCalc";

export type CrProps = {
  info: PosterInfo;
  /** หนังของปกนี้ เลขเรื่องหรือที่อยู่ไฟล์ · หน้าต่างดูเองว่าอยู่คลังไหนแล้วใช้สัดส่วนช่องปกของคลังนั้น (BUGS ข้อ 889.1) */
  movie?: string | null;
  /** ปกของคลังหนังผู้ใหญ่ ช่องปกตั้ง 0.705 ปกนอน 1.487 · ส่งเองเมื่อไม่รู้ว่าเป็นไฟล์ไหน เช่นหน้าจัดการปกที่รู้แค่รหัส */
  adult?: boolean;
  start?: CropChoice | null;
  defaultFormat: "jpg" | "png";
  defaultQuality: number;
  onCancel: () => void;
  /** คืน Promise ได้ หน้าครอปรอจนเสร็จ ไม่สำเร็จขึ้นเหตุผลข้างปุ่ม (BUGS ข้อ 709) */
  onUse: (c: CropChoice) => void | Promise<void>;
  /** เลือกรูปใหม่จากหน้าต่างนี้ ได้ที่อยู่รูปแล้วหน้าเจ้าของเปิดรูปนั้นต่อ */
  onPickImage: (path: string) => void;
  /** ช่องปกของหน้าเสียงและซับ · ไม่ส่ง = หน้าใส่โปสเตอร์ */
  target?: CropTarget;
  /** ระบบจับคู่รูปปก · เลือกช่องปกตั้งปกนอน ปรับเอียง · ไม่ต้องเลือกชนิดไฟล์กับคุณภาพ ใช้ค่าในหน้าตั้งค่าตอนยืนยัน
      สลับช่อง · keep คือค่าของช่องเดิมที่แก้ไว้ ให้จำลงแถวก่อนเปิดช่องใหม่ ไม่ได้แก้อะไรเป็น null */
  link?: {
    movie: string;
    orient: "tall" | "wide";
    onOrient: (o: "tall" | "wide", keep: CropChoice | null) => void | Promise<void>;
  };
  /** ไม่ส่งมา หน้าต่างเปิดครอปละเอียดของตัวเอง กดใช้แล้วส่งผลทาง onUse · ส่งมาเมื่อหน้าเจ้าของต้องทำต่อเอง (BUGS ข้อ 654 889.1) */
  /** ไปหน้าครอปละเอียด ชนิดไฟล์กับคุณภาพที่เลือกไว้ไปด้วย */ onDetail?: (
    geo: Geometry,
    format: "jpg" | "png",
    quality: number,
  ) => void;
};

export function useCropState(p: CrProps) {
  const { info } = p;
  // รวมเข้าไฟล์จากปกนอน แล้วกดครอปต่อที่หน้าใส่โปสเตอร์ ค่า 16 : 9 ต้องไม่หาย
  // ช่องปกนอนของหน้าเสียงและซับ (target cover_land) ก็เป็นกรอบ 16 : 9 ตั้งแต่เปิด ไม่ต้องรอค่าครอปเดิม (BUGS ข้อ 32)
  /* หน้าใส่โปสเตอร์ (ไม่มี target ไม่ใช่หน้าจับคู่ปก) เลือกได้ว่าเป็นปกตั้งหรือปกนอน · ปกนอนใช้หน้าครอป 16 : 9 ตัวเดียวกับช่องปกนอนของหน้าเสียงและซับ
     ฝั่ง Rust แนบรูปแนวนอนเป็น cover_land และเก็บปกตั้งเดิมไว้เอง (poster.rs) · ตั้งต้นปกตั้ง หรือตามค่าครอปเดิม (BUGS ข้อ 58 พี่กันสั่ง "เอาส่ก่อนเลือกแบบปก") */
  const pickOrient = !p.target || p.link;
  const [orient, setOrient] = useState<"tall" | "wide">(p.start?.geo.aspect === "wide" ? "wide" : "tall");
  const wideSlot = p.link
    ? p.link.orient === "wide"
    : p.target === "cover_land" || (pickOrient ? orient === "wide" : p.start?.geo.aspect === "wide");
  const [modeRaw, setModeRaw] = useState<Geometry["mode"]>(p.start?.geo.mode ?? "crop");
  // เปิดต่อจากครอปละเอียดหรือปกที่คงสัดส่วนจริง กรอบคงสัดส่วนเดิมจนกว่าจะเลือกแบบปกเอง (BUGS ข้อ 682.3 694)
  // start เป็นค่าของช่องที่เปิดอยู่เสมอ สลับช่องแล้วหน้าเจ้าของส่งค่าของช่องนั้นมาใหม่
  // คลังหนังผู้ใหญ่ กรอบเดิมพอดีช่องอยู่แล้วนับเป็นตัดให้พอดี ไม่ขึ้นแบบซ้ำสองอัน (BUGS ข้อ 889)
  const slotAr = slotRatio(p.adult, wideSlot);
  const started = freeRatio(p.start?.geo, info);
  const freeStart = p.adult && started && fitsSlot(started, slotAr) ? null : started;
  const mode: Geometry["mode"] = modeRaw === "free" && !freeStart ? "crop" : modeRaw;
  const free = mode === "free" ? freeStart : null;
  const ar = free ?? slotAr;
  const [view, setView] = useState<View>(() => (p.start ? fromGeo(p.start.geo, info, ar) : START));
  /** ออกจากสัดส่วนจริง กรอบใหม่ใหญ่สุดที่อยู่ในกรอบเดิม ปกหน้าที่ครอปไว้ไม่หลุดไปโดนสันหรือปกหลัง · กลับมาได้กรอบที่เปิดมา */
  const setMode = (m: Geometry["mode"]) => {
    if (m === mode) return;
    if (m === "free" && freeStart && p.start) setView(fromGeo(p.start.geo, info, freeStart));
    else if (mode === "free") setView((v) => fitInside(info, v, ar, slotAr));
    setModeRaw(m);
  };
  const [pad, setPad] = useState(p.start?.geo.pad ?? PADS[0].c);
  // สลับช่องปกที่ใช้รูปเดียวกัน หน้าต่างเดิมใส่ค่าครอปของช่องนั้น ทำตอนวาดเลย ไม่กะพริบ (BUGS ข้อ 646 709)
  // ช่องนั้นยังไม่เคยครอป ได้กรอบเต็มกลางรูป หมุนกับพลิกตามเดิม
  const [slot, setSlot] = useState(p.link?.orient);
  if (p.link && p.link.orient !== slot) {
    setSlot(p.link.orient);
    const g = p.start?.geo;
    setModeRaw(g?.mode ?? "crop");
    setView((v) =>
      g
        ? fromGeo(g, info, freeRatio(g, info) ?? slotRatio(p.adult, p.link?.orient === "wide"))
        : { ...v, cx: 0.5, cy: 0.5, z: 1 },
    );
    if (g) setPad(g.pad);
  }
  /** สีที่เลือกเองล่าสุด ขึ้นเป็นช่องสีต่อจากสีให้เลือก กดสีอื่นแล้วยังกดกลับมาได้ (BUGS ข้อ 55 ต่อ) */
  const [own, setOwn] = useState<string | null>(() => (PADS.some((c) => c.c === pad) ? null : pad));
  const pickPad = (c: string) => {
    setPad(c);
    if (!PADS.some((x) => x.c === c)) setOwn(c);
  };
  const [format, setFormat] = useState<"jpg" | "png">(p.start?.format ?? p.defaultFormat);
  const [quality, setQuality] = useState(p.start?.quality ?? p.defaultQuality);
  /** สวิตช์ย่อรูปที่ใหญ่เกิน ตั้งจากปุ่มตั้งค่ารูปในหน้านี้ได้ · เปลี่ยนแล้วคิดขนาดรูปใหม่ (ฝั่ง Rust อ่านค่าตั้งตอนทำรูป) */
  const shrink = useSettings().settings?.shrinkLargePosters;
  /** ตัวเลขที่กำลังพิมพ์ในช่องคุณภาพ · พิมพ์ค้างหรือเกินช่วงไม่ใช้ ออกจากช่องแล้วกลับเป็นค่าล่าสุดที่ใช้ได้ */
  const [qText, setQText] = useState<string | null>(null);
  const [render, setRender] = useState<RenderInfo | null>(null);
  const [jpgBytes, setJpgBytes] = useState<number | null>(null);
  /** ชุดค่าที่ทำภาพตัวอย่างเสร็จแล้ว ยังไม่ตรงกับค่าปัจจุบันคือกำลังทำอยู่ */
  const [doneKey, setDoneKey] = useState("");
  const [using, setUsing] = useState(false);
  const [smallOk, setSmallOk] = useState(false);
  const seq = useRef(0);

  const lay = useMemo(() => layout(info, view, ar), [info, view, ar]);
  // ค่าใหม่ส่งเฉพาะตอนใช้ หน้าอื่นได้ค่าเท่าเดิมทุกตัว
  const geo: Geometry = {
    rotate: view.rotate,
    flip: view.flip,
    // ฝั่ง Rust แบบ crop ตัดเป็น 2 : 3 หรือ 16 : 9 เสมอ ช่องของคลังหนังผู้ใหญ่จึงส่งแบบ free ได้ตามกรอบที่เห็น
    mode: free || (p.adult && (wideSlot || mode === "crop")) ? "free" : wideSlot ? "crop" : mode,
    pad,
    x: lay.nx,
    y: lay.ny,
    w: lay.nw,
    h: lay.nh,
    ...(view.tilt ? { tilt: view.tilt } : {}),
    ...(wideSlot ? { aspect: "wide" } : {}),
  };
  const geoKey = JSON.stringify(geo);
  const renderKey = [geoKey, format, quality, shrink].join("|");
  const busy = doneKey !== renderKey;

  // ขนาดไฟล์จริง · คิดใหม่หลังหยุดลากราว 0.25 วินาที · ผลเก่าที่มาช้าทิ้ง
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(() => {
      posterApi
        .render(geo, format, quality, { sizes: format === "jpg", target: p.target })
        .then((r) => {
          if (n !== seq.current) return;
          setRender(r);
          if (format === "jpg") setJpgBytes(r.bytes);
          setDoneKey(renderKey);
        })
        .catch(() => {
          if (n === seq.current) setDoneKey(renderKey);
        });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey, format, quality, shrink]);

  if (smallOk && render && !render.small) setSmallOk(false);

  /** กดใช้รูปนี้ไม่สำเร็จ (เช่น ช่องปกนอนของหน้าเสียงและซับได้รูปแนวตั้ง) ขึ้นเหตุผลข้างปุ่ม · เดิมไม่มีที่บอก กดแล้วเงียบ */
  // ผูกกับค่าที่กดใช้ตอนนั้น ปรับครอปหรือเปลี่ยนชนิดไฟล์แล้วข้อความหายเอง
  const [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const useKey = geoKey + format;
  const useErr = failed?.key === useKey ? failed.text : null;
  const use = async () => {
    if (using) return;
    setUsing(true);
    setFailed(null);
    try {
      const r = await posterApi.render(geo, format, quality, { choose: true, target: p.target });
      await p.onUse({ geo, format, quality, render: r });
    } catch (e) {
      setFailed({ key: useKey, text: String(e) });
    } finally {
      setUsing(false);
    }
  };
  /** สลับช่องปกตั้งปกนอน · ค่าที่แก้ไว้ในช่องเดิมต้องไม่หายเงียบ จำลงแถวให้ก่อน · ไม่ได้แก้อะไร ไม่จด แถวจะได้ไม่ขึ้นว่าครอปแล้ว */
  const startKey = useRef(geoKey);
  // สลับช่องปกที่ใช้รูปเดียวกันไม่ต้องโหลดรูปใหม่ · ตั้งจุดเริ่มใหม่ให้ช่องที่เพิ่งสลับ (BUGS ข้อ 646)
  useEffect(() => {
    if (p.link) startKey.current = geoKey;
  }, [p.link?.orient]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchSlot = async (o: "tall" | "wide") => {
    if (using || !p.link || o === p.link.orient) return;
    setUsing(true);
    setFailed(null);
    try {
      if (geoKey === startKey.current) {
        await p.link.onOrient(o, null);
        return;
      }
      const r = await posterApi.render(geo, format, quality, { choose: true, target: p.target });
      await p.link.onOrient(o, { geo, format, quality, render: r });
    } catch (e) {
      setFailed({ key: useKey, text: String(e) });
    } finally {
      setUsing(false);
    }
  };
  return {
    info,
    freeStart,
    pickOrient,
    orient,
    setOrient,
    wideSlot,
    ar,
    view,
    setView,
    mode,
    setMode,
    pad,
    setPad,
    own,
    setOwn,
    pickPad,
    format,
    setFormat,
    quality,
    setQuality,
    shrink,
    qText,
    setQText,
    render,
    setRender,
    jpgBytes,
    setJpgBytes,
    busy,

    using,
    setUsing,
    smallOk,
    setSmallOk,
    seq,
    lay,
    geo,
    geoKey,
    useErr,

    use,
    startKey,
    switchSlot,
    p,
  };
}
