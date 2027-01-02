//! เทสของ delay.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

fn tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}
fn av(name: &str) -> Option<PathBuf> {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("เสียงซับ")
        .join(name);
    match dunce::canonicalize(&p) {
        Ok(p) => Some(p),
        Err(_) if std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref() == Ok("1") => None,
        Err(e) => panic!(
            "ไม่มีไฟล์ทดสอบ {} ({e}) · รัน node scripts/make-test-media.mjs ก่อน",
            p.display()
        ),
    }
}

// FFT กับ cross-correlation แบบเดิมก่อนเปลี่ยนเป็น crate realfft ที่ครอบ rustfft (BUGS ข้อ 313.4) เก็บไว้เทียบผล
/// FFT แบบ radix-2 ในที่ · ความยาวต้องเป็นกำลังของ 2
fn old_fft(re: &mut [f32], im: &mut [f32]) {
    let n = re.len();
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let ang = -2.0 * std::f64::consts::PI / len as f64;
        let (wr, wi) = (ang.cos(), ang.sin());
        let half = len / 2;
        for start in (0..n).step_by(len) {
            let (mut cr, mut ci) = (1.0f64, 0.0f64);
            for k in 0..half {
                let (a, b) = (start + k, start + k + half);
                let (br, bi) = (
                    re[b] as f64 * cr - im[b] as f64 * ci,
                    re[b] as f64 * ci + im[b] as f64 * cr,
                );
                let (ar, ai) = (re[a] as f64, im[a] as f64);
                re[a] = (ar + br) as f32;
                im[a] = (ai + bi) as f32;
                re[b] = (ar - br) as f32;
                im[b] = (ai - bi) as f32;
                let ncr = cr * wr - ci * wi;
                ci = cr * wi + ci * wr;
                cr = ncr;
            }
        }
        len <<= 1;
    }
}

fn old_xcorr(a: &[f32], b: &[f32]) -> Option<(f64, f64)> {
    if a.len() < 64 || b.len() < a.len() {
        return None;
    }
    let n = (a.len() + b.len()).next_power_of_two();
    let (mut ar, mut ai) = (vec![0f32; n], vec![0f32; n]);
    let (mut br, mut bi) = (vec![0f32; n], vec![0f32; n]);
    ar[..a.len()].copy_from_slice(a);
    br[..b.len()].copy_from_slice(b);
    old_fft(&mut ar, &mut ai);
    old_fft(&mut br, &mut bi);
    // conj(A) × B แล้วถอดกลับ · ได้ r[k] = Σ a[i] b[i + k]
    for i in 0..n {
        let (xr, xi, yr, yi) = (ar[i], -ai[i], br[i], bi[i]);
        ar[i] = xr * yr - xi * yi;
        ai[i] = -(xr * yi + xi * yr);
    }
    old_fft(&mut ar, &mut ai);
    let ea: f64 = a.iter().map(|&v| (v as f64) * (v as f64)).sum();
    let mut pre = vec![0f64; b.len() + 1];
    for (i, &v) in b.iter().enumerate() {
        pre[i + 1] = pre[i] + (v as f64) * (v as f64);
    }
    let last = b.len() - a.len();
    let score = |k: usize| {
        let eb = pre[k + a.len()] - pre[k];
        if ea <= 0.0 || eb <= 0.0 {
            0.0
        } else {
            (ar[k] as f64 / n as f64) / (ea * eb).sqrt()
        }
    };
    let (mut bk, mut bs) = (0usize, f64::MIN);
    for k in 0..=last {
        let s = score(k);
        if s > bs {
            bs = s;
            bk = k;
        }
    }
    // ยอดระหว่างตัวอย่าง จากพาราโบลาสามจุด
    let mut pos = bk as f64;
    if bk > 0 && bk < last {
        let (l, c, r) = (score(bk - 1), bs, score(bk + 1));
        let d = l - 2.0 * c + r;
        if d.abs() > 1e-12 {
            pos += (0.5 * (l - r) / d).clamp(-0.5, 0.5);
        }
    }
    Some((pos, bs.max(0.0)))
}

fn noise(seed: u32, n: usize) -> Vec<f32> {
    let mut x = seed;
    (0..n)
        .map(|_| {
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            (x as f32 / u32::MAX as f32) - 0.5
        })
        .collect()
}

/// ตัวหาเสียงช้าเร็วได้ตำแหน่งกับคะแนนเท่าตัวเดิม · เสียงซ่าเลื่อนหลายระยะ ความยาวหลายแบบ
#[test]
fn xcorr_same_as_old_code() {
    for (seed, total, start, len) in [
        (1u32, 20000usize, 5037usize, 8000usize),
        (2, 50000, 123, 4096),
        (3, 33333, 20000, 9000),
        (4, 9000, 0, 64),
    ] {
        let b = noise(seed, total);
        let mut a = b[start..start + len].to_vec();
        // ใส่เสียงรบกวนเล็กน้อยให้ยอดไม่ตรงพอดีตัวอย่าง
        for (v, e) in a.iter_mut().zip(noise(seed + 100, len)) {
            *v += 0.05 * e;
        }
        let (pn, sn) = xcorr(&a, &b).unwrap();
        let (po, so) = old_xcorr(&a, &b).unwrap();
        assert!(
            (pn - po).abs() < 1e-3 && (sn - so).abs() < 1e-4,
            "seed {seed} ตัวใหม่ {pn} {sn} ตัวเดิม {po} {so}"
        );
        assert!(
            (pn - start as f64).abs() < 0.6,
            "seed {seed} ได้ {pn} ต้องได้ราว {start}"
        );
    }
}

/// cross-correlation หาตำแหน่งได้ละเอียดกว่าหนึ่งตัวอย่าง · เสียงซ่าที่เลื่อน 37 ตัวอย่าง
#[test]
fn xcorr_finds_shift() {
    let mut x = 12345u32;
    let noise: Vec<f32> = (0..20000)
        .map(|_| {
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            (x as f32 / u32::MAX as f32) - 0.5
        })
        .collect();
    let a = noise[5037..13037].to_vec();
    let (k, s) = xcorr(&a, &noise[..]).unwrap();
    assert!((k - 5037.0).abs() < 0.6 && s > 0.99, "ได้ {k} คะแนน {s}");
    assert!(xcorr(&a[..10], &noise).is_none());
}

#[test]
fn spots_and_args() {
    let (ps, win) = spots(60.0);
    assert_eq!(win, 12.0);
    assert!(
        ps[0] >= MARGIN && ps[2] + win + MARGIN <= 60.0 && ps[0] < ps[1] && ps[1] < ps[2],
        "{ps:?}"
    );
    let (ps2, win2) = spots(7200.0);
    assert_eq!(win2, 15.0);
    assert!(
        (ps2[0] - 576.0).abs() < 1e-9 && ps2[2] < 7200.0 * 0.9,
        "{ps2:?}"
    );
    let a = preview_args(
        Path::new("D:\\หนัง\\ดาวตก (2024).mkv"),
        Path::new("D:\\พากย์ไทย.ac3"),
        0,
        -120.0,
        24.0,
        20.0,
        Path::new("C:\\tmp\\p.mkv"),
    );
    let s = a
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join(" ");
    assert!(
        s.contains("-seek_timestamp 1 -ss 24.000 -t 20.000 -i D:\\หนัง\\ดาวตก (2024).mkv")
            && s.contains("-ss 24.120 -t 20.000 -i D:\\พากย์ไทย.ac3")
            && s.contains("-map 0:V:0 -map 1:0 -c copy"),
        "{s}"
    );
}

/// พากย์ไทยที่เลื่อนจริง 120 ms (ชื่อไฟล์ DELAY -120ms) หาได้ −120 ±10 ms สามช่วงเท่ากัน ไม่ต้องตั้งความเร็ว
/// เสียง PAL 25 fps เทียบตรง ๆ ไม่ติด ลองยืดแล้วได้คู่ 25 → 23.976
#[test]
fn finds_real_delay_and_speed() {
    let Some(movie) = av("ดาวตก (2024).mkv") else {
        return;
    };
    let th = av("ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3").unwrap();
    let f = find(&tools(), &movie, 1, &th, 0).unwrap();
    assert!(
        (f.delay + 120.0).abs() <= 10.0 && f.speed.is_none() && !f.uneven && f.score > 0.5,
        "{f:?}"
    );
    assert!(
        f.windows.iter().all(|w| (w.delay + 120.0).abs() <= 10.0),
        "{f:?}"
    );
    let pal = av("ดาวตก (2024) PAL 25fps.ac3").unwrap();
    let g = find(&tools(), &movie, 1, &pal, 0).unwrap();
    assert_eq!(g.speed, Some([25.0, 23.976]), "{g:?}");
    assert!(
        g.score > 0.4 && g.direct < g.score - 0.2 && g.delay.abs() <= 30.0,
        "{g:?}"
    );
    // คลื่นเสียงไว้วาด
    let v = view(
        &tools(),
        (&movie, 1),
        (&th, 0),
        (24.0, 12.0),
        1.0,
        None,
        600,
    )
    .unwrap();
    assert!(
        v.a.len() >= 590
            && v.a.len() <= 610
            && (v.b.len() as f64 - v.a.len() as f64 * 14.0 / 12.0).abs() < 4.0,
        "{} {}",
        v.a.len(),
        v.b.len()
    );
    assert!(v.a.iter().any(|&x| x > 0.99) && v.b.iter().all(|&x| (0.0..=1.0).contains(&x)));
}

/// ช่วงที่เงียบสนิทไม่มีคำตอบ ไม่ใช่ดีเลย์ห้าวินาที และไม่ทำให้อีกสองช่วงที่ตรงกันถูกเตือน (BUGS ข้อ 1526)
#[test]
fn a_silent_window_has_no_say() {
    assert!(xcorr(&[0.0; 100], &[0.0; 400]).is_none());
    let win = |delay: f64, score: f64| Win {
        at: 0.0,
        delay,
        score,
    };
    let quiet_end = [win(120.0, 0.9), win(122.0, 0.8), win(0.0, 0.0)];
    assert_eq!(verdict(&quiet_end), (122.0, 0.9, false));
    let cut = [win(120.0, 0.9), win(900.0, 0.8), win(0.0, 0.0)];
    assert!(verdict(&cut).2, "สองช่วงที่เทียบได้ไม่ตรงกัน ยังต้องเตือน");
    let none = [win(5.0, 0.1), win(0.0, 0.0), win(9.0, 0.2)];
    assert!(verdict(&none).1 < WEAK);
}

/// ไฟล์ลองฟังต้องได้เสียงเลื่อนตามดีเลย์จริง ทั้งที่กระโดดเข้ากลางเรื่องทั้งสองไฟล์ (BUGS ข้อ 1526)
#[test]
fn the_preview_sounds_where_the_delay_puts_it() {
    let t = crate::app::testkit::TempDir::new("delay-preview");
    let (film, sound, out) = (
        t.path().join("ภาพ.mkv"),
        t.path().join("เสียง.wav"),
        t.path().join("ลอง.mkv"),
    );
    let ff = |line: &str, to: &Path| {
        let args = crate::app::tools::words(line).into_iter();
        let args = args.chain([to.into()]);
        let made = crate::app::tools::run_tool(&tools(), "ffmpeg", args).unwrap();
        assert!(
            made.status.success(),
            "{}",
            String::from_utf8_lossy(&made.stderr)
        );
    };
    ff(
        "-v error -f lavfi -i testsrc=s=64x64:r=25:d=20 -g 1 -c:v mpeg4",
        &film,
    );
    // เสียงเริ่มดังที่วินาทีที่ 10 ของไฟล์เสียง
    ff(
        "-v error -f lavfi -i sine=f=500:r=8000:d=5,adelay=10000,apad=whole_dur=20 -ac 1",
        &sound,
    );
    for delay in [500.0, -500.0] {
        let args = preview_args(&film, &sound, 0, delay, 8.0, 6.0, &out);
        let made = crate::app::tools::run_tool(&tools(), "ffmpeg", args).unwrap();
        assert!(
            made.status.success(),
            "{}",
            String::from_utf8_lossy(&made.stderr)
        );
        let mut args = crate::app::tools::words("-v error -i");
        args.push(out.clone().into());
        args.extend(crate::app::tools::words(
            "-map 0:a -af aresample=async=1:first_pts=0 -ar 8000 -f s16le -",
        ));
        let pcm = crate::app::tools::run_tool(&tools(), "ffmpeg", args)
            .unwrap()
            .stdout;
        let loud = pcm
            .as_chunks::<2>()
            .0
            .iter()
            .position(|b| i16::from_le_bytes(*b).unsigned_abs() > 500);
        let heard = loud.unwrap() as f64 / 8000.0;
        let want = 10.0 + delay / 1000.0 - 8.0;
        assert!(
            (heard - want).abs() < 0.06,
            "ดีเลย์ {delay} ได้ยินที่ {heard} ควรเป็น {want}"
        );
    }
}
