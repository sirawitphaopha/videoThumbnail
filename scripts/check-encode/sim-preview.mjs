// ภาพก่อนกับหลังเฟรมเดียวของ Rust จำลอง แทน venc_preview (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 2) · รันในหน้าเว็บหลัง simLook ห้ามอ้างของข้างนอก
// ภาพหลังวาดจากค่าที่หน้าจอส่งมาจริง ตัด หมุน ย่อ สี ซับ ส่งค่าผิดภาพก็ผิดให้เห็น · ตัววาดอยู่ sim-draw.mjs
export function simPreview(S) {
  /** ทุกครั้งที่หน้าจอขอภาพ { id, at, job, state: wait | ok | cancelled | fail, answer, done เวลาที่ตอบ } */
  S.shots = [];
  /** ตัวกรองที่เปิดอยู่เป็นคำสั้น ๆ วาดไว้มุมภาพหลัง */
  function applied({ spec, burn }) {
    const f = S.filtersOf(spec),
      out = [],
      say = (on, text) => on && out.push(text);
    say(
      f.scan,
      `${f.scan} ${f.scan === "deint" ? `${f.deint}${f.double ? " สองเท่า" : ""}${f.onlyMarked ? " เฉพาะที่เป็น" : ""}` : ""}`,
    );
    say(f.noise.kind, `${f.noise.kind} ${f.noise.level}`);
    say(f.deblock, `deblock ${f.deblock}`);
    say(f.deband, `deband ${f.deband}`);
    say(f.sharpen.kind, `${f.sharpen.kind} ${f.sharpen.level}`);
    say(f.chroma, `chroma ${f.chroma}`);
    for (const [k, v] of Object.entries(f.color))
      say(JSON.stringify(v) !== JSON.stringify(S.filtersOff.color[k]), `${k} ${JSON.stringify(v)}`);
    say(f.lut, `LUT ${S.nameOf(f.lut)}`);
    say(f.rotate, `หมุน ${f.rotate}`);
    say(f.flip, `กลับด้าน ${f.flip}`);
    say(f.fps.mode, `fps ${f.fps.mode} ${f.fps.value}`);
    say(f.fadeIn || f.fadeOut, `fade ${f.fadeIn} ${f.fadeOut}`);
    for (const k of ["dedup", "deflicker", "deshake"]) say(f[k], k);
    say(f.logo, `โลโก้ ${f.logo?.corner} ${f.logo?.size} ${f.logo?.alpha}`);
    say(f.text, `ข้อความ ${f.text?.value} ${f.text?.corner} ${f.text?.size}${f.text?.timecode ? " timecode" : ""}`);
    say(burn, burn?.kind === "file" ? `ซับ ${S.nameOf(burn.path)}` : `ซับแทร็ก ${burn?.stream}`);
    return out;
  }

  function make(job, at) {
    if (S.previewFail) throw S.fail("preview", "ทำภาพตัวอย่างไม่สำเร็จ", [S.previewFail]);
    const src = S.readSource(job.src),
      stuck = S.pictureProblems(job, src).filter((p) => p.block);
    if (stuck.length)
      throw S.fail(
        "settings",
        "ค่าที่ตั้งใช้ด้วยกันไม่ได้",
        stuck.map((p) => p.text),
      );
    // นาฬิกาเดียวกับช่วงที่ตัด อยู่นอกช่วงเลื่อนเข้ามาให้ · frame ที่คืนนับในไฟล์ใหม่ บนภาพวาดเลขเฟรมของต้นฉบับ
    const [from, to] = job.cut ?? [0, src.duration],
      last = Math.max(0, S.outFrames(job, src) - 1),
      time = Math.max(from, Math.min(to, at)),
      frame = Math.min(last, Math.round(((time - from) / (to - from)) * (last + 1))),
      shape = S.shapeOf(job.spec, src, job.crop),
      f = S.filtersOf(job.spec),
      { crop: border, scan } = S.lookOf(job.src),
      base = {
        frame: Math.round(time * src.video.fps),
        full: shape.full,
        border,
        combed: scan.kind !== "progressive" && scan.kind !== "unknown",
      };
    return {
      before: S.drawPicture("before", base),
      after: S.drawPicture("after", {
        ...base,
        combed: base.combed && !f.scan,
        shape,
        rotate: f.rotate,
        flip: f.flip,
        fit: job.spec.picture.aspect ? job.spec.picture.aspectFit : "",
        gray: f.color.gray,
        bright: f.color.brightness / 250,
        burn: job.burn ? "น้ำค้างกลั่นตัวใต้ปีกผีเสื้อ" : "",
        applied: applied(job),
      }),
      width: shape.out.w,
      height: shape.out.h,
      frame,
    };
  }

  /** ภาพเล็กกระจายทั้งเรื่อง หน้าต่างปรับภาพใช้หาฉากมืดกับฉากสว่าง · สว่างขึ้นตามเวลา ช่วงแรกมืดสุด ช่วงที่สี่ในห้าสว่างสุด */
  S.commands.grab_sheet_frames = ({ movie, count, width }) => {
    const { duration } = S.readSource(movie),
      c = Object.assign(document.createElement("canvas"), { width, height: Math.round((width * 9) / 16) }),
      g = c.getContext("2d");
    return {
      duration,
      frames: Array.from({ length: count }, (_, i) => {
        const at = (i + 0.5) / count;
        g.fillStyle = `hsl(210 30% ${Math.round(at < 0.85 ? 4 + at * 100 : 40)}%)`;
        g.fillRect(0, 0, c.width, c.height);
        return { t: duration * at, data: c.toDataURL("image/jpeg", 0.8) };
      }),
    };
  };

  S.commands.venc_preview = async ({ job, at, id }) => {
    const shot = { id, at, job, state: "wait", answer: null, done: 0 };
    S.shots.push(shot);
    // previewLate จำลองตัวเก่าที่ยกเลิกไม่ทัน คำตอบมาถึงทีหลังตัวใหม่
    if (!S.previewLate) S.halt(id);
    try {
      shot.answer = await S.stoppable(id, S.previewWaits.shift() ?? S.previewMs, () => make(job, at));
      shot.state = "ok";
      return shot.answer;
    } catch (e) {
      shot.state = e.kind === "cancelled" ? "cancelled" : "fail";
      throw e;
    } finally {
      shot.done = performance.now();
    }
  };
}
