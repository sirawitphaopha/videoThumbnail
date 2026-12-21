//! รูปกราฟเป็น PNG กับ TIFF ทีละแถว ไม่กางทั้งรูปในหน่วยความจำ (BUGS ข้อ 174.12)
//! แยกจาก graphimg/mod.rs ตามเกณฑ์ไฟล์ยาว 450 บรรทัด ตอนเพิ่มตัวเขียน TIFF ทีละแถบ (BUGS ข้อ 173 แบ่งเองตอนแตะ)
//! เดิมถอดทั้งรูปจากหน้าจอเป็นก้อน 8 bit แปลงเป็นก้อนตามความลึกสีอีกก้อน ตัวเข้ารหัสของ image คัดลอกเป็นลำดับไบต์ของไฟล์อีกก้อน
//! รูปกว้าง 8,192 จุดของไฟล์ 7.1 แรมเพิ่ม PNG 8 bit 379 MB TIFF 16 bit 937 MB · ตอนนี้ในหน่วยความจำมีแค่ไฟล์จากหน้าจอกับแถวที่กำลังแปลง
use super::*;
use std::io::{Seek, Write};

/// แปลงรูปเป็นแบบสี ความลึก และช่องโปร่งใสที่ตั้ง · into_* ปล่อยก้อนเดิมทันทีที่แปลงเสร็จ · ใช้ทั้ง TIFF ทั้งรูปและ PNG ทีละแถว
pub(super) fn convert_to(src: DynamicImage, gray: bool, deep: bool, alpha: bool) -> DynamicImage {
    match (gray, deep, alpha) {
        (true, true, true) => DynamicImage::ImageLumaA16(src.into_luma_alpha16()),
        (true, false, true) => DynamicImage::ImageLumaA8(src.into_luma_alpha8()),
        (false, true, true) => DynamicImage::ImageRgba16(src.into_rgba16()),
        (false, false, true) => DynamicImage::ImageRgba8(src.into_rgba8()),
        (true, true, false) => DynamicImage::ImageLuma16(src.into_luma16()),
        (true, false, false) => DynamicImage::ImageLuma8(src.into_luma8()),
        (false, true, false) => DynamicImage::ImageRgb16(src.into_rgb16()),
        (false, false, false) => DynamicImage::ImageRgb8(src.into_rgb8()),
    }
}

/// PNG แปลงทีละแถว อ่านแถวจาก PNG ของหน้าจอแล้วเขียนแถวลงไฟล์ใหม่ทันที ในหน่วยความจำมีแค่ไฟล์ต้นทางกับไฟล์ที่เข้ารหัสแล้ว
/// (BUGS ข้อ 174.12 · เดิมถอดทั้งรูปเป็นก้อน 8 bit แปลงเป็นก้อน 16 bit อีกก้อน ตัวเข้ารหัสของ image คัดลอกเป็นลำดับไบต์ของ PNG อีกก้อน
///  แล้วคัดลอกไฟล์ทั้งไฟล์ซ้ำตอนแทรก pHYs)
/// · สีแปลงทีละแถวด้วย convert_to ตัวเดียวกับแบบเดิม (image 0.25 คิดขาวดำด้วยเลขทศนิยมตามระบบสีของรูป สูตรจำนวนเต็มปัดเศษต่างไป 1 ระดับ) ภาพที่ถอดออกมาจึงตรงกับแบบเดิมทุกจุด
/// · ค่าบีบอัดกับตัวกรองตรงกับที่ PngEncoder ของ image ส่งให้ png · DPI เขียนในช่อง pHYs หน่วยจุดต่อเมตร
pub(super) fn png_rows(
    srcs: &[&[u8]],
    o: &GraphImg,
    alpha: bool,
) -> Result<(Vec<u8>, u32, u32), String> {
    let bad_out = |e: png::EncodingError| format!("เข้ารหัส PNG ไม่สำเร็จ: {e}");
    let mut rows = Rows::open(srcs, fix_of(srcs, o)?)?;
    let (w, h) = (rows.w, rows.h);
    let deep = o.bits == 16;
    let color = match (o.gray, alpha) {
        (true, true) => png::ColorType::GrayscaleAlpha,
        (true, false) => png::ColorType::Grayscale,
        (false, true) => png::ColorType::Rgba,
        (false, false) => png::ColorType::Rgb,
    };
    let mut buf = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut buf, w, h);
        enc.set_color(color);
        enc.set_depth(if deep {
            png::BitDepth::Sixteen
        } else {
            png::BitDepth::Eight
        });
        enc.set_compression(match o.compress.as_str() {
            "fast" => png::Compression::Fast,
            "best" => png::Compression::High,
            _ => png::Compression::Balanced,
        });
        enc.set_filter(png::Filter::Adaptive);
        let ppm = (o.dpi.clamp(1, 9600) as f64 / 0.0254).round() as u32;
        enc.set_pixel_dims(Some(png::PixelDimensions {
            xppu: ppm,
            yppu: ppm,
            unit: png::Unit::Meter,
        }));
        let mut wr = enc.write_header().map_err(bad_out)?;
        let mut sw = wr.stream_writer().map_err(bad_out)?;
        let mut be = Vec::new();
        while let Some(out) = rows.next(o.gray, deep, alpha)? {
            let bytes = if deep {
                // ค่า 16 bit ในหน่วยความจำเรียงตามเครื่อง PNG เก็บแบบไบต์สูงก่อน
                be.clear();
                for c in out.as_bytes().as_chunks::<2>().0 {
                    be.extend(u16::from_ne_bytes([c[0], c[1]]).to_be_bytes());
                }
                &be[..]
            } else {
                out.as_bytes()
            };
            std::io::Write::write_all(&mut sw, bytes)
                .map_err(|e| format!("เข้ารหัส PNG ไม่สำเร็จ: {e}"))?;
        }
        sw.finish().map_err(bad_out)?;
    }
    Ok((buf, w, h))
}

/// ถอด PNG ของหน้าจอแบบทีละแถว จานสีกับช่องโปร่งใสแบบ tRNS กางเป็นสีจริง ผ้าใบเป็น 8 bit อยู่แล้ว ไฟล์ 16 bit ที่หลุดมาลดเป็น 8 bit แบบเดียวกับที่หน้าจอวาด
fn reader(png: &[u8]) -> Result<png::Reader<Cursor<&[u8]>>, String> {
    let mut dec = png::Decoder::new(Cursor::new(png));
    dec.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    dec.read_info()
        .map_err(|e| format!("อ่านรูปจากหน้าจอไม่ได้: {e}"))
}

/// ตัวอ่าน PNG ของหน้าจอทีละแถว ต่อหลายไฟล์จากบนลงล่าง (แถบหัวรูปแล้วตัวกราฟ · BUGS ข้อ 174.12) กว้างเท่ากันทุกไฟล์
/// แต่ละแถวแปลงด้วย convert_to ตัวเดียวกับแบบเดิม ภาพที่ได้จึงตรงกับแปลงทั้งรูปทุกจุด · fix ทำพื้นโปร่งใสทีละแถว (fix_row)
pub(super) struct Rows<'a> {
    rds: Vec<png::Reader<Cursor<&'a [u8]>>>,
    cur: usize,
    pub(super) w: u32,
    pub(super) h: u32,
    fix: bool,
}

impl<'a> Rows<'a> {
    pub(super) fn open(srcs: &[&'a [u8]], fix: bool) -> Result<Self, String> {
        let rds = srcs
            .iter()
            .map(|p| reader(p))
            .collect::<Result<Vec<_>, _>>()?;
        let w = rds.first().map(|r| r.info().width).ok_or("ไม่มีรูปที่จะบันทึก")?;
        if rds.iter().any(|r| r.info().width != w) {
            return Err("อ่านรูปจากหน้าจอไม่ได้ หัวรูปกับตัวกราฟกว้างไม่เท่ากัน".into());
        }
        let h = rds.iter().map(|r| r.info().height).sum();
        Ok(Self {
            rds,
            cur: 0,
            w,
            h,
            fix,
        })
    }

    /// แถวดิบถัดไป ข้ามไปไฟล์ถัดไปเมื่อไฟล์บนหมด · คืนจำนวนช่องสีของแถวด้วย
    fn raw(&mut self) -> Result<Option<(Vec<u8>, usize)>, String> {
        while self.cur < self.rds.len() {
            let rd = &mut self.rds[self.cur];
            let inch = rd.output_color_type().0.samples();
            if let Some(r) = rd
                .next_row()
                .map_err(|e| format!("อ่านรูปจากหน้าจอไม่ได้: {e}"))?
            {
                return Ok(Some((r.data().to_vec(), inch)));
            }
            self.cur += 1;
        }
        Ok(None)
    }

    /// แถวถัดไปที่แปลงเป็นแบบที่ตั้งแล้ว · None จบรูป
    pub(super) fn next(
        &mut self,
        gray: bool,
        deep: bool,
        alpha: bool,
    ) -> Result<Option<DynamicImage>, String> {
        let bad_row = || "อ่านรูปจากหน้าจอไม่ได้ แถวภาพยาวไม่ตรงความกว้าง".to_string();
        let Some((mut px, mut inch)) = self.raw()? else {
            return Ok(None);
        };
        if self.fix {
            px = rgba8(&px, inch);
            inch = 4;
            fix_row(&mut px);
        }
        let w = self.w;
        let one = match inch {
            1 => DynamicImage::ImageLuma8(
                image::ImageBuffer::from_raw(w, 1, px).ok_or_else(bad_row)?,
            ),
            2 => DynamicImage::ImageLumaA8(
                image::ImageBuffer::from_raw(w, 1, px).ok_or_else(bad_row)?,
            ),
            3 => {
                DynamicImage::ImageRgb8(image::ImageBuffer::from_raw(w, 1, px).ok_or_else(bad_row)?)
            }
            _ => DynamicImage::ImageRgba8(
                image::ImageBuffer::from_raw(w, 1, px).ok_or_else(bad_row)?,
            ),
        };
        Ok(Some(convert_to(one, gray, deep, alpha)))
    }
}

/// แถวดิบเป็น RGBA 8 bit แบบที่ผ้าใบของหน้าจอเก็บ ขาวดำกระจายเป็นสามช่องเท่ากัน ไม่มีช่องโปร่งใสถือว่าทึบ
fn rgba8(px: &[u8], inch: usize) -> Vec<u8> {
    if inch == 4 {
        return px.to_vec();
    }
    let mut out = Vec::with_capacity(px.len() / inch * 4);
    for p in px.chunks_exact(inch) {
        match inch {
            1 => out.extend([p[0], p[0], p[0], 255]),
            2 => out.extend([p[0], p[0], p[0], p[1]]),
            _ => out.extend([p[0], p[1], p[2], 255]),
        }
    }
    out
}

/// พื้นหลังโปร่งใสตอนบันทึก (พี่กันสั่ง 10 พ.ย. 2569 ตั้งในหน้าตั้งค่า) · ย้ายจาก alphaOf ของหน้าจอ สูตรเดิมทุกตัวเลข (BUGS ข้อ 174.12)
/// พื้นขาวกับพื้นอ่อนของกราฟ (ทุกช่องสีตั้งแต่ 245) โปร่งใสหมด สีอ่อนรอบเส้นกับขอบตัวหนังสือ (ตั้งแต่ 200) ถอดสีขาวออกเป็นความโปร่งใสบางส่วน ขอบจึงเนียน
/// สีที่เข้มกว่านั้นทึบเหมือนเดิม · ปัดเศษแบบ Math.round ของ JavaScript
pub(super) fn fix_row(px: &mut [u8]) {
    let round = |x: f64| (x + 0.5).floor().clamp(0.0, 255.0) as u8;
    for p in px.as_chunks_mut::<4>().0 {
        let lo = p[0].min(p[1]).min(p[2]);
        if lo >= 245 {
            p[3] = 0;
            continue;
        }
        if lo < 200 {
            continue;
        }
        let a = (255 - p[0]).max(255 - p[1]).max(255 - p[2]) as f64 / 255.0;
        for v in p.iter_mut().take(3) {
            *v = round(255.0 - (255.0 - *v as f64) / a);
        }
        p[3] = round(a * p[3] as f64);
    }
}

/// นับจุดมืดทุก 16 จุดตามลำดับจุดของทั้งรูป (หัวรูปต่อด้วยตัวกราฟ) แบบ alphaOf เดิม
#[derive(Default)]
pub(super) struct DarkCount {
    idx: u64,
    dark: u64,
    seen: u64,
}

impl DarkCount {
    pub(super) fn feed(&mut self, px: &[u8], inch: usize) {
        for p in px.chunks_exact(inch) {
            if self.idx.is_multiple_of(16) {
                self.seen += 1;
                let m = if inch >= 3 {
                    p[0].max(p[1]).max(p[2])
                } else {
                    p[0]
                };
                if m < 60 {
                    self.dark += 1;
                }
            }
            self.idx += 1;
        }
    }
    /// กราฟพื้นมืด (หน้าความถี่) จุดมืดเกินสี่ในสิบ เก็บพื้นทึบตามที่หน้าตั้งค่าบอก ไม่เจาะตัวหนังสือสีขาวเป็นรูใส (AUDIT ข้อ 111)
    pub(super) fn dark(&self) -> bool {
        self.seen > 0 && self.dark as f64 / self.seen as f64 > 0.4
    }
}

/// รูปทั้งรูปสำหรับ JPG WebP HEIC ที่ตัวเข้ารหัสต้องได้ทั้งรูป · ไฟล์เดียวที่ไม่ต้องทำพื้นโปร่งใสถอดตรงแบบเดิม
/// หลายไฟล์ต่อเป็นผืนเดียวจากบนลงล่าง ปล่อยแต่ละไฟล์ทันทีที่คัดลอกเสร็จ · fix ทำพื้นโปร่งใสทั้งผืนด้วย fix_row ตัวเดียวกับทีละแถว
pub(super) fn load_full(srcs: &[&[u8]], fix: bool) -> Result<DynamicImage, String> {
    let dec = |p: &[u8]| {
        image::load_from_memory_with_format(p, ImageFormat::Png)
            .map_err(|e| format!("อ่านรูปจากหน้าจอไม่ได้: {e}"))
    };
    if srcs.len() == 1 && !fix {
        return dec(srcs[0]);
    }
    let dims = srcs
        .iter()
        .map(|p| reader(p).map(|r| (r.info().width, r.info().height)))
        .collect::<Result<Vec<_>, _>>()?;
    let w = dims.first().map(|d| d.0).ok_or("ไม่มีรูปที่จะบันทึก")?;
    if dims.iter().any(|d| d.0 != w) {
        return Err("อ่านรูปจากหน้าจอไม่ได้ หัวรูปกับตัวกราฟกว้างไม่เท่ากัน".into());
    }
    let mut out = image::RgbaImage::new(w, dims.iter().map(|d| d.1).sum());
    let mut y = 0i64;
    for p in srcs {
        let one = dec(p)?.into_rgba8();
        image::imageops::replace(&mut out, &one, 0, y);
        y += one.height() as i64;
    }
    if fix {
        for row in out.chunks_exact_mut(w as usize * 4) {
            fix_row(row);
        }
    }
    Ok(DynamicImage::ImageRgba8(out))
}

/// ต้องทำพื้นโปร่งใสไหม · ตั้งพื้นโปร่งใส ชนิดไฟล์เก็บความโปร่งใสได้ และไม่ใช่กราฟพื้นมืด (อ่านแถวทุกแถวหนึ่งรอบก่อนเขียน แบบ alphaOf ที่นับก่อนแก้)
pub(super) fn fix_of(srcs: &[&[u8]], o: &GraphImg) -> Result<bool, String> {
    if !(o.transparent && matches!(o.format.as_str(), "png" | "webp" | "tiff")) {
        return Ok(false);
    }
    let mut n = DarkCount::default();
    let mut rows = Rows::open(srcs, false)?;
    while let Some((px, inch)) = rows.raw()? {
        n.feed(&px, inch);
    }
    Ok(!n.dark())
}

/// ค่า 16 bit ของแถวที่แปลงแล้ว (ในหน่วยความจำเรียงตามเครื่อง)
fn u16s(img: &DynamicImage) -> Vec<u16> {
    img.as_bytes()
        .as_chunks::<2>()
        .0
        .iter()
        .map(|c| u16::from_ne_bytes([c[0], c[1]]))
        .collect()
}

/// TIFF ไม่บีบอัดทีละแถบ แถบละราว 1 MB ตามที่ตัวเข้ารหัสของ tiff ตั้ง เขียนลงตัวเขียนที่ส่งมา (ไฟล์ตรง หรือก้อนในหน่วยความจำของหน้าเฟรม)
/// ค่าที่เขียนตรงกับตัวเข้ารหัส TIFF ของ image แบบเดิม (ไม่บีบอัด ไม่มีตัวทำนาย) · DPI ใส่ในค่า XResolution YResolution หน่วยนิ้ว
/// ขาวดำแบบมีช่องโปร่งใส ตัวเข้ารหัส TIFF ของ image ไม่รองรับมาตั้งแต่เดิม บอกเป็นข้อความภาษาไทยแทน
pub(super) fn tiff_rows<W: Write + Seek>(
    srcs: &[&[u8]],
    o: &GraphImg,
    alpha: bool,
    out: W,
) -> Result<(u32, u32), String> {
    use tiff::encoder::colortype::{Gray8, Gray16, RGB8, RGB16, RGBA8, RGBA16};
    let mut rows = Rows::open(srcs, fix_of(srcs, o)?)?;
    let (w, h) = (rows.w, rows.h);
    let deep = o.bits == 16;
    let dpi = o.dpi.clamp(1, 9600);
    let mut enc =
        tiff::encoder::TiffEncoder::new(out).map_err(|e| format!("เข้ารหัส TIFF ไม่สำเร็จ: {e}"))?;
    let k = (o.gray, deep, alpha);
    let bytes = |r: &DynamicImage| r.as_bytes().to_vec();
    match k {
        (true, _, true) => {
            return Err(
                "เข้ารหัส TIFF ไม่สำเร็จ TIFF ขาวดำแบบมีช่องโปร่งใสยังทำไม่ได้ ปิดพื้นโปร่งใสหรือเลือก PNG แทน"
                    .into(),
            );
        }
        (true, false, false) => strips::<Gray8, _>(&mut enc, &mut rows, dpi, k, bytes)?,
        (true, true, false) => strips::<Gray16, _>(&mut enc, &mut rows, dpi, k, u16s)?,
        (false, false, false) => strips::<RGB8, _>(&mut enc, &mut rows, dpi, k, bytes)?,
        (false, true, false) => strips::<RGB16, _>(&mut enc, &mut rows, dpi, k, u16s)?,
        (false, false, true) => strips::<RGBA8, _>(&mut enc, &mut rows, dpi, k, bytes)?,
        (false, true, true) => strips::<RGBA16, _>(&mut enc, &mut rows, dpi, k, u16s)?,
    }
    Ok((w, h))
}

/// เขียนรูปหนึ่งรูปทีละแถบ · เก็บแถวที่แปลงแล้วจนครบจำนวนตัวอย่างของแถบถัดไปแล้วเขียน
fn strips<C, W>(
    enc: &mut tiff::encoder::TiffEncoder<W>,
    rows: &mut Rows,
    dpi: u32,
    (gray, deep, alpha): (bool, bool, bool),
    take: impl Fn(&DynamicImage) -> Vec<C::Inner>,
) -> Result<(), String>
where
    C: tiff::encoder::colortype::ColorType,
    W: Write + Seek,
    [C::Inner]: tiff::encoder::TiffValue,
{
    let bad = |e: tiff::TiffError| format!("เข้ารหัส TIFF ไม่สำเร็จ: {e}");
    let mut img = enc.new_image::<C>(rows.w, rows.h).map_err(bad)?;
    img.resolution(
        tiff::tags::ResolutionUnit::Inch,
        tiff::encoder::Rational { n: dpi, d: 1 },
    );
    let mut strip: Vec<C::Inner> = Vec::new();
    while let Some(r) = rows.next(gray, deep, alpha)? {
        strip.extend(take(&r));
        if strip.len() as u64 == img.next_strip_sample_count() {
            img.write_strip(&strip).map_err(bad)?;
            strip.clear();
        }
    }
    if !strip.is_empty() || img.next_strip_sample_count() != 0 {
        return Err("เข้ารหัส TIFF ไม่สำเร็จ จำนวนแถวจากหน้าจอไม่ครบตามความสูงของรูป".into());
    }
    img.finish().map_err(bad)
}
