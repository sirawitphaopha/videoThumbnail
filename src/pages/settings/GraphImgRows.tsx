/* แถวตั้งค่ารูปกราฟที่บันทึก ขนาด ชนิดไฟล์ สี DPI คุณภาพ ที่เก็บ ชื่อไฟล์ และปุ่มกลับค่าตั้งต้น (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useEffect, useRef, useState } from "react";
import { GRAPH_IMG_DEFAULT, pickFolder, type GraphImg } from "../../lib/api";
import { IcFolder } from "../../components/icons";
import { J, Keep, Phr, Seg, Switch } from "../../components/ui";
import { IcRefresh } from "../../components/icons";
import { IbTick } from "../../components/icons";
import { ImgSlide, NumField } from "./imgFields";
import { useLatestRef } from "../../lib/useLatestRef";

/** ตั้งค่ารูปกราฟที่บันทึก (พี่กันสั่ง 9 พ.ย. 2569 "bit dpi เลือกได้ เราขอละเอียดแบบเนิร์ดไปเลย") · ค่าตั้งต้นแคลร์ตั้ง กว้าง 2560 PNG 8 bit 300 dpi */
const IMG_WIDTHS = [0, 1920, 2560, 3840, 7680],
  IMG_DPIS = [72, 96, 150, 300, 600];
const WIDTH_STOPS = [320, 640, 1280, 1920, 2560, 3200, 3840, 5120, 6400, 7680, 8192],
  DPI_STOPS = [72, 96, 150, 200, 300, 400, 600, 800, 1200],
  QUALITY_STOPS = [1, 25, 50, 60, 70, 75, 80, 85, 90, 92, 95, 98, 100];

export function GraphImgRows({
  value: saved,
  onChange,
}: {
  value: GraphImg;
  onChange: (v: GraphImg) => Promise<boolean>;
}) {
  // ค่าระหว่างลากแถบ ยังไม่บันทึก ช่องตัวเลข ปุ่ม และขนาดพิมพ์อ่านจากค่านี้ เลขจึงขยับตาม
  const [draft, setDraftNow] = useState<Partial<GraphImg>>({});
  // ค่าที่ส่งไปแล้วแต่หน้าจอยังไม่ได้ค่าใหม่กลับมา · ทุกการส่งรวมค่าที่ค้างอยู่ด้วย ค่าที่กดก่อนจึงไม่โดนค่าที่ส่งทีหลังทับคืน
  // (AUDIT ข้อ 136 · เดิมลากแถบคุณภาพแล้วรีบกด JPG ตัวตั้งเวลาของแถบส่งทั้งก้อนจากค่าเก่า ชนิดไฟล์เด้งกลับเป็น PNG)
  const pending = useRef<Partial<GraphImg>>({});
  const draftRef = useRef<Partial<GraphImg>>({});
  const savedRef = useLatestRef(saved);
  const setDraft = (p: Partial<GraphImg>) => {
    draftRef.current = { ...draftRef.current, ...p };
    setDraftNow(draftRef.current);
  };
  useEffect(() => {
    // ค่าที่บันทึกแล้วตรงกับที่ค้าง เอาออกจากที่ค้าง · ค่าแถบที่ยังลากค้างอยู่เก็บไว้
    for (const k of Object.keys(pending.current) as (keyof GraphImg)[])
      if (saved[k] === pending.current[k]) delete pending.current[k];
  }, [saved]);
  // oxlint-disable-next-line react/refs -- ค่าที่ส่งค้างอยู่เปลี่ยนพร้อมร่างที่สั่งวาดใหม่เสมอ เก็บนอกการวาดเพื่อไม่ให้การส่งสองครั้งทับกัน (AUDIT ข้อ 136)
  const o: GraphImg = { ...saved, ...pending.current, ...draft };
  const up = (p: Partial<GraphImg>) => {
    // ค่าแถบที่ลากค้างไปด้วยในครั้งเดียว ตัวตั้งเวลาของแถบที่ตามมาทีหลังเห็นว่าส่งไปแล้วจะไม่ส่งซ้ำ
    pending.current = { ...pending.current, ...draftRef.current, ...p };
    draftRef.current = {};
    setDraftNow({});
    void onChange({ ...savedRef.current, ...pending.current }).then((ok) => {
      if (!ok) pending.current = {};
    });
  };
  /** ตัวตั้งเวลาของแถบ ส่งเฉพาะเมื่อค่านั้นยังค้างอยู่ ถ้าการกดค่าอื่นส่งไปพร้อมกันแล้วไม่ส่งซ้ำ */
  const commitSlide = (k: "width" | "dpi" | "quality", v: number) => {
    if (draftRef.current[k] === v) up({ [k]: v });
  };
  /** ปุ่มกลับค่าตั้งต้น (BUGS ข้อ 7) · ตรงกับค่าตั้งต้นทุกช่อง = กดไม่ได้ จางไว้ */
  // oxlint-disable-next-line react/refs -- อ่านจากค่ารวมข้างบน
  const isDefault = (Object.keys(GRAPH_IMG_DEFAULT) as (keyof GraphImg)[]).every((k) => o[k] === GRAPH_IMG_DEFAULT[k]);
  const [resetDone, setResetDone] = useState(false);
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);
  const reset = async () => {
    if (isDefault) return;
    draftRef.current = {};
    setDraftNow({});
    pending.current = { ...GRAPH_IMG_DEFAULT };
    const ok = await onChange({ ...GRAPH_IMG_DEFAULT });
    if (!ok) {
      pending.current = {};
      return;
    }
    setResetDone(true);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setResetDone(false), 1800);
  };
  const pickDir = async () => {
    const d = await pickFolder("เลือกโฟลเดอร์เก็บรูปกราฟ");
    if (d) up({ dirMode: "folder", dir: d });
  };
  // ทุกแถวอยู่ตลอด เปลี่ยนชนิดไฟล์แล้วเพจไม่เลื่อน อันที่ใช้ไม่ได้จางไว้ เหตุผลขึ้นตอนชี้ (พี่กันสั่ง 9 พ.ย. 2569 "ตอนเราเลือกแต่ละนามสกุล ตัวเพจมันเลื่อน เราอยากให้มัน fix และอันไหนปรับไม่ได้จะจางไว้")
  // เดิมเตือนแรมตอนบันทึก 16 bit (AUDIT ข้อ 113) เพราะฝั่ง Rust ถือภาพราวสามชุด · ตอนนี้ PNG กับ TIFF เขียนทีละแถว 16 bit กว้าง 8,192 จุดแรมเพิ่มราว 20 MB
  // จึงเอาคำเตือนออก (BUGS ข้อ 174.12 · พี่กันสั่ง "เเค่บันทึกภาพ ใช้เเรมเยอะขนาดนั้นเลยเหรอ ไปทำใหัมันลื่นๆ หาวิธีมา")
  const f = o.format,
    deepOk = f === "png" || f === "tiff",
    dpiOk = f === "png" || f === "jpg" || f === "tiff",
    qualOk = f === "jpg" || f === "heic",
    subOk = f === "jpg",
    packOk = f === "png";
  const name = f === "webp" ? "WebP" : f === "heic" ? "HEIC" : f.toUpperCase();
  const cm = o.width && dpiOk ? ` เมื่อ${J}พิมพ์จะ${J}กว้าง ${((o.width / o.dpi) * 2.54).toFixed(1)} เซนติเมตร` : "";
  return (
    <>
      <h4 className="imghead">รูปกราฟที่บันทึก</h4>
      <div className="setrow" data-img-row="width">
        <div className="lbl">
          ความกว้างรูป
          <span className="small">
            <Phr>
              {"ความสูงตามสัดส่วนกราฟ ตอนบันทึกโปรแกรมจะอ่านเสียงใหม่ที่ความละเอียดนี้โดยไม่ต้องซูมก่อน แต่รูปใหญ่ใช้เวลานานขึ้น" + cm}
            </Phr>
          </span>
        </div>
        <span className="imgstack">
          <span className="imgctl">
            <Seg
              small
              label="ความกว้างรูป"
              value={String(IMG_WIDTHS.includes(o.width) ? o.width : "own")}
              onChange={(v) => {
                if (v !== "own") up({ width: Number(v) });
              }}
              options={[
                { value: "0", label: "ตามจอ" },
                { value: "1920", label: "1920" },
                { value: "2560", label: "2560" },
                { value: "3840", label: "3840" },
                { value: "7680", label: "7680" },
              ]}
            />
            <NumField
              value={o.width}
              min={0}
              max={8192}
              label="พิมพ์ความกว้างเอง"
              unit="px"
              onCommit={(width) => up({ width: width && width < 320 ? 320 : width })}
              data="data-img-width"
            />
          </span>
          <ImgSlide
            value={o.width || 320}
            stops={WIDTH_STOPS}
            major={[320, 1280, 2560, 3840, 6400, 8192]}
            fineMarks={[320, 1920, 3840, 5760, 8192]}
            label="ความกว้างรูป"
            onDrag={(width) => setDraft({ width })}
            onCommit={(width) => commitSlide("width", width)}
            data="data-img-slide-width"
          />
        </span>
      </div>
      <div className="setrow" data-img-row="format">
        <div className="lbl">
          ชนิดไฟล์
          <span className="small">
            <Phr>PNG TIFF และ WebP ไม่เสียคุณภาพ ส่วน JPG กับ HEIC ไฟล์เล็กกว่า แต่ขอบตัวหนังสือกับเส้นอาจฟุ้ง</Phr>
          </span>
        </div>
        <Seg
          small
          label="ชนิดไฟล์"
          value={o.format}
          onChange={(format) => up({ format })}
          options={[
            { value: "png", label: "PNG" },
            { value: "jpg", label: "JPG" },
            { value: "webp", label: "WebP" },
            { value: "heic", label: "HEIC" },
            { value: "tiff", label: "TIFF" },
          ]}
        />
      </div>
      <div className="setrow" data-img-row="bits">
        <div className="lbl">
          ความลึกสี
          <span className="small" data-img-bits-note>
            <Phr>ใช้ได้กับ PNG และ TIFF กราฟวาดจาก 8 bit ต่อช่องสี ถ้าเลือก 16 bit ไฟล์จะใหญ่ขึ้นแต่รายละเอียดสีไม่ได้เพิ่ม</Phr>
          </span>
        </div>
        <Seg
          small
          label="ความลึกสี"
          value={String(deepOk ? o.bits : 8)}
          onChange={(v) => up({ bits: Number(v) as 8 | 16 })}
          disabledReason={deepOk ? undefined : `${name} เก็บได้ 8 bit`}
          options={[
            { value: "8", label: "8 bit" },
            { value: "16", label: "16 bit" },
          ]}
        />
      </div>
      <div className="setrow" data-img-row="gray">
        <div className="lbl">
          ชุดสี
          <span className="small">
            <Phr>ขาวดำเก็บช่องสีเดียว เส้นของแต่ละไฟล์จะแยกกันด้วยสีไม่ได้</Phr>
          </span>
        </div>
        <Seg
          small
          label="ชุดสี"
          value={o.gray ? "gray" : "rgb"}
          onChange={(v) => up({ gray: v === "gray" })}
          options={[
            { value: "rgb", label: "RGB" },
            { value: "gray", label: "ขาวดำ" },
          ]}
        />
      </div>
      {/* พื้นหลังโปร่งใส (พี่กันสั่ง 10 พ.ย. 2569 "เราชอบตอนบันทึกแล้วพื้นหลังโปร่งใสจัง เอาไปที่ตั้งค่าหน่อย") */}
      <div className="setrow" data-img-row="bg">
        <div className="lbl">
          พื้นหลัง
          <span className="small">
            <Phr>พื้นโปร่งใสใช้ได้กับ PNG WebP และ TIFF วางบนสไลด์หรือเอกสารสีอื่นแล้วไม่มีกรอบขาว แต่กราฟสเปกตรัมที่พื้นดำยังทึบ</Phr>
          </span>
        </div>
        <Seg
          small
          label="พื้นหลัง"
          value={o.transparent && o.format !== "jpg" && o.format !== "heic" ? "clear" : "solid"}
          onChange={(v) => up({ transparent: v === "clear" })}
          disabledReason={
            o.format === "jpg" || o.format === "heic" ? `${name} เก็บพื้นโปร่งใสไม่ได้ ให้ใช้ PNG WebP หรือ TIFF` : undefined
          }
          options={[
            { value: "solid", label: "ทึบ" },
            { value: "clear", label: "โปร่งใส" },
          ]}
        />
      </div>
      <div className="setrow" data-img-row="dpi">
        <div className="lbl">
          DPI
          <span className="small">
            <Phr>ใช้ได้กับ PNG JPG และ TIFF โดยไม่เปลี่ยนจำนวนพิกเซล เป็นค่าบอกขนาดตอนพิมพ์ที่เก็บในไฟล์จริง</Phr>
          </span>
        </div>
        <span className="imgstack">
          <span className="imgctl">
            <Seg
              small
              label="DPI"
              value={String(IMG_DPIS.includes(o.dpi) ? o.dpi : "own")}
              disabledReason={dpiOk ? undefined : `ไฟล์ ${name} ไม่มีที่เก็บค่า DPI`}
              onChange={(v) => {
                if (v !== "own") up({ dpi: Number(v) });
              }}
              options={IMG_DPIS.map((d) => ({ value: String(d), label: String(d) }))}
            />
            <NumField
              reason={dpiOk ? undefined : `ไฟล์ ${name} ไม่มีที่เก็บค่า DPI`}
              value={o.dpi}
              min={1}
              max={9600}
              label="พิมพ์ DPI เอง"
              unit="dpi"
              onCommit={(dpi) => up({ dpi })}
              data="data-img-dpi"
            />
          </span>
          <ImgSlide
            reason={dpiOk ? undefined : `ไฟล์ ${name} ไม่มีที่เก็บค่า DPI`}
            value={o.dpi}
            stops={DPI_STOPS}
            fineMarks={[72, 300, 600, 900, 1200]}
            label="DPI"
            onDrag={(dpi) => setDraft({ dpi })}
            onCommit={(dpi) => commitSlide("dpi", dpi)}
            data="data-img-slide-dpi"
          />
        </span>
      </div>
      <div className="setrow" data-img-row="quality">
        <div className="lbl">
          คุณภาพ
          <span className="small">
            <Phr>ใช้ได้กับ JPG และ HEIC ตั้งได้ตั้งแต่ 1 ถึง 100 ค่าตั้งต้นคือ 92 ซึ่งเห็นต่างจากต้นฉบับยากแล้ว</Phr>
          </span>
        </div>
        <span className="imgstack">
          <NumField
            reason={qualOk ? undefined : `ไฟล์ ${name} ไม่ลดคุณภาพ ช่องนี้ใช้ได้กับ JPG และ HEIC`}
            value={o.quality}
            min={1}
            max={100}
            label="คุณภาพ"
            unit="/ 100"
            onCommit={(quality) => up({ quality })}
            data="data-img-quality"
          />
          <ImgSlide
            reason={qualOk ? undefined : `ไฟล์ ${name} ไม่ลดคุณภาพ ช่องนี้ใช้ได้กับ JPG และ HEIC`}
            value={o.quality}
            stops={QUALITY_STOPS}
            major={[1, 25, 50, 70, 80, 90, 100]}
            fineMarks={[1, 25, 50, 75, 100]}
            label="คุณภาพ"
            onDrag={(quality) => setDraft({ quality })}
            onCommit={(quality) => commitSlide("quality", quality)}
            data="data-img-slide-quality"
          />
        </span>
      </div>
      <div className="setrow" data-img-row="sub">
        <div className="lbl">
          Chroma subsampling
          <span className="small">
            <Phr>
              ใช้ได้กับ JPG แบบ 4:4:4 เก็บสีครบ เส้นสีบนกราฟคมกว่า แบบ 4:2:0 ไฟล์เล็กลง ส่วน HEIC ใช้ 4:2:0 เพื่อให้เปิดได้ทุกโปรแกรม
            </Phr>
          </span>
        </div>
        <Seg
          small
          label="Chroma subsampling"
          value={f === "heic" ? "420" : o.subsampling}
          disabledReason={subOk ? undefined : "ใช้ได้กับ JPG"}
          onChange={(subsampling) => up({ subsampling })}
          options={[
            { value: "444", label: "4:4:4" },
            { value: "420", label: "4:2:0" },
          ]}
        />
      </div>
      <div className="setrow" data-img-row="compress">
        <div className="lbl">
          การบีบอัด PNG
          <span className="small">
            <Phr>ใช้ได้กับ PNG ภาพเหมือนกันทุกระดับ ต่างกันแค่ขนาดไฟล์กับเวลาบันทึก</Phr>
          </span>
        </div>
        <Seg
          small
          label="การบีบอัด PNG"
          value={o.compress}
          disabledReason={packOk ? undefined : "ใช้ได้กับ PNG"}
          onChange={(compress) => up({ compress })}
          options={[
            { value: "fast", label: "เร็ว" },
            { value: "default", label: "ปกติ" },
            { value: "best", label: "เล็กสุด" },
          ]}
        />
      </div>
      {/* พี่กันสั่ง 9 พ.ย. 2569 "เอาที่อยู่ไฟล์เป็นค่าตั้งต้นด้วย" · "เราหมายถึงตั้งค่านี้ ที่อยู่ตรงนี้" */}
      <div className="setrow" data-img-row="dir">
        <div className="lbl">
          ที่เก็บรูป
          <span className="small" style={{ overflowWrap: "anywhere" }}>
            {o.dirMode === "folder" && o.dir ? o.dir : <Phr>โฟลเดอร์เดียวกับไฟล์ที่ดูอยู่ ส่วนหน้าเทียบใช้โฟลเดอร์ของไฟล์ที่ 1</Phr>}
          </span>
        </div>
        <span className="imgctl">
          <Seg
            small
            label="ที่เก็บรูป"
            value={o.dirMode === "folder" && o.dir ? "folder" : "beside"}
            onChange={(v) => {
              if (v === "beside") up({ dirMode: "beside" });
              else void pickDir();
            }}
            options={[
              { value: "beside", label: "ข้างไฟล์ที่ดูอยู่" },
              { value: "folder", label: "โฟลเดอร์ที่เลือก" },
            ]}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pickDir()} data-img-dir>
            <IcFolder size={15} />
            เปลี่ยน
          </button>
        </span>
      </div>
      <div className="setrow" data-img-row="ask">
        <div className="lbl">
          ถามที่เก็บทุกครั้ง
          <span className="small">
            <Phr>เปิดไว้จะขึ้นกล่องเลือกที่เก็บและแก้ชื่อได้ ส่วนเมื่อปิด กดบันทึกแล้วเก็บเลย ถ้าชื่อซ้ำจะต่อท้ายด้วย (2) ไม่เขียนทับ</Phr>
          </span>
        </div>
        <Switch on={o.ask} onChange={(ask) => up({ ask })} label="ถามที่เก็บทุกครั้ง" />
      </div>
      <div className="setrow" data-img-row="title">
        <div className="lbl">
          แถบหัวรูป
          <span className="small">
            <Phr>ชื่อไฟล์กับช่วงเวลาบนรูป หน้าเทียบจะบอกสีของแต่ละไฟล์ด้วย ส่วนกราฟความถี่มีชื่อในตัวอยู่แล้ว</Phr>
          </span>
        </div>
        <Switch on={o.title} onChange={(title) => up({ title })} label="แถบหัวรูป" />
      </div>
      <div className="setrow" data-img-row="name">
        <div className="lbl">
          ใส่ชื่อกราฟในชื่อไฟล์
          <span className="small">
            <Phr>ชื่อไฟล์จะเป็นแบบ เพลง รูปคลื่น.png ถ้าชื่อซ้ำจะต่อท้ายด้วย (2) ไม่เขียนทับ</Phr>
          </span>
        </div>
        <Switch on={o.nameGraph} onChange={(nameGraph) => up({ nameGraph })} label="ใส่ชื่อกราฟในชื่อไฟล์" />
      </div>
      <div className="setrow">
        <div className="lbl">
          กลับค่าตั้งต้น
          <span className="small">
            <Phr>กลับเป็นกว้าง 2560 px, PNG, 8 bit, RGB, 300 dpi, เก็บข้างไฟล์ และถามที่เก็บทุกครั้ง</Phr>
          </span>
        </div>
        {/* BUGS ข้อ 7 พี่กันสั่ง "ตอนกดกลับค่าเดิม มันจะมี animation บอก เเล้วมีเครื่องหมายติ๊กถูก ว่าเสร็จเเล้ว ส่วนถ้าปรับเเล้ว มันจะกดไม่ได้ จางไว้เลย"
          มีค่าที่ปรับไว้ กดได้ · กดแล้วไอคอนหมุนแล้วติ๊กถูกเด้งขึ้น ขึ้นว่ากลับค่าแล้ว · ค่าเป็นค่าตั้งต้นอยู่แล้ว จางและกดไม่ได้ ข้อความบนปุ่มเป็นเหตุผลในตัว ความกว้างคงที่ทุกสถานะ */}
        <button
          type="button"
          className={"btn btn-ghost btn-sm resetbtn" + (resetDone ? " done" : isDefault ? " idle" : "")}
          aria-disabled={isDefault || undefined}
          title={isDefault ? "ทุกช่องเป็นค่าตั้งต้นอยู่แล้ว" : undefined}
          onClick={() => void reset()}
          data-img-reset={resetDone ? "done" : isDefault ? "idle" : "ready"}
        >
          <Keep
            icon={resetDone || isDefault ? <IbTick size={15} /> : <IcRefresh size={15} />}
            all={["กลับค่าตั้งต้น", "กลับค่าแล้ว", "เป็นค่าตั้งต้นแล้ว"]}
          >
            {resetDone ? "กลับค่าแล้ว" : isDefault ? "เป็นค่าตั้งต้นแล้ว" : "กลับค่าตั้งต้น"}
          </Keep>
        </button>
      </div>
    </>
  );
}
