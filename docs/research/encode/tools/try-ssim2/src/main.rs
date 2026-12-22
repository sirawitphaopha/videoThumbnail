//! ลองเทียบ fast-ssim2 กับ ssimulacra2 ว่าคะแนนตรงกันไหม และเร็วกว่ากี่เท่า
//! เรียก try-ssim2 <ต้นฉบับ.png> <ภาพที่เข้ารหัส.png>... พิมพ์ผลบรรทัดละภาพ คั่นด้วยแท็บ
use fast_ssim2::{PixelFormat, PixelView, Ssimulacra2Reference, compute_ssimulacra2};
use ssimulacra2::{ColorPrimaries, Rgb, TransferCharacteristic, compute_frame_ssimulacra2};
use std::{error::Error, hint::black_box, time::Instant};

type Res<T> = Result<T, Box<dyn Error>>;
const ROUNDS: u32 = 7;

/// ภาพ RGB 8 บิตกับขนาด
struct Img {
    data: Vec<u8>,
    w: u32,
    h: u32,
}

impl Img {
    fn open(path: &str) -> Res<Self> {
        let i = image::open(path)?.to_rgb8();
        let (w, h) = i.dimensions();
        Ok(Self {
            data: i.into_raw(),
            w,
            h,
        })
    }
    fn view(&self) -> Res<PixelView<'_>> {
        Ok(PixelView::new(
            &self.data,
            self.w,
            self.h,
            self.w as usize * 3,
            PixelFormat::RGB8_SRGB,
        )
        .map_err(|e| format!("{e:?}"))?)
    }
    /// แปลงเป็นทศนิยมแบบที่เครตเดิมรับ นับเวลารวมด้วยเพราะใช้จริงก็ต้องแปลง
    fn rgb(&self) -> Res<Rgb> {
        let v = self
            .data
            .chunks_exact(3)
            .map(|p| {
                [
                    f32::from(p[0]) / 255.0,
                    f32::from(p[1]) / 255.0,
                    f32::from(p[2]) / 255.0,
                ]
            })
            .collect();
        Ok(Rgb::new(
            v,
            self.w as usize,
            self.h as usize,
            TransferCharacteristic::SRGB,
            ColorPrimaries::BT709,
        )
        .map_err(|e| format!("{e:?}"))?)
    }
}

/// เวลากลางของหลายรอบ มิลลิวินาที กับผลรอบสุดท้าย
fn timed(mut f: impl FnMut() -> Res<f64>) -> Res<(f64, f64)> {
    let mut t = Vec::new();
    let mut score = f()?;
    for _ in 0..ROUNDS {
        let s = Instant::now();
        score = black_box(f()?);
        t.push(s.elapsed().as_secs_f64() * 1000.0);
    }
    t.sort_by(f64::total_cmp);
    Ok((score, t[t.len() / 2]))
}

fn main() -> Res<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (src, rest) = args.split_first().ok_or("ต้องใส่ภาพต้นฉบับ")?;
    let a = Img::open(src)?;
    let reference = Ssimulacra2Reference::new(&a.view()?).map_err(|e| format!("{e:?}"))?;
    for p in rest {
        let b = Img::open(p)?;
        let (old, t_old) = timed(|| {
            Ok(compute_frame_ssimulacra2(a.rgb()?, b.rgb()?).map_err(|e| format!("{e:?}"))?)
        })?;
        let (new, t_new) = timed(|| {
            Ok(compute_ssimulacra2(&a.view()?, &b.view()?).map_err(|e| format!("{e:?}"))?)
        })?;
        let (cached, t_cached) = timed(|| {
            Ok(reference
                .compare(&b.view()?)
                .map_err(|e| format!("{e:?}"))?)
        })?;
        println!("{p}\t{old:.4}\t{new:.4}\t{cached:.4}\t{t_old:.1}\t{t_new:.1}\t{t_cached:.1}");
    }
    Ok(())
}
