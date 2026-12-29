//! ลิงก์ที่หน้าขอบคุณเปิดได้ รายการตายตัว หน้าจอส่งที่อยู่อื่นมาเปิดไม่ได้ (แยกจาก latest.rs BUGS ข้อ 732.1)

/// ลิงก์ในหน้าขอบคุณ ข้อความบนการ์ดกับที่อยู่จริง · รับเฉพาะรายการนี้ หน้าจอส่งที่อยู่อื่นมาเปิดไม่ได้ (พี่กันสั่ง 9 พ.ย. 2569 "ลิงก์ที่ใส่ในการ์ดขอบคุณ ขอให้มันกดเปิดได้ที")
pub(super) const THANK_LINKS: &[(&str, &str)] = &[
    ("github.com/alexkay/spek", "https://github.com/alexkay/spek"),
    (
        "videohelp.com/software/Bitrate-Viewer",
        "https://www.videohelp.com/software/Bitrate-Viewer",
    ),
    ("audacityteam.org", "https://www.audacityteam.org/"),
    ("aegisub.org", "https://aegisub.org/"),
    (
        "github.com/SubtitleEdit/subtitleedit",
        "https://github.com/SubtitleEdit/subtitleedit",
    ),
    ("mpv.io", "https://mpv.io/"),
    (
        "huggingface.co/fancyfeast/joytag",
        "https://huggingface.co/fancyfeast/joytag",
    ),
    (
        "github.com/ggml-org/whisper.cpp",
        "https://github.com/ggml-org/whisper.cpp",
    ),
    (
        "github.com/YuanGongND/ast",
        "https://github.com/YuanGongND/ast",
    ),
    (
        "github.com/cubicibo/SUPer",
        "https://github.com/cubicibo/SUPer",
    ),
    (
        "github.com/ImageOptim/gifski",
        "https://github.com/ImageOptim/gifski",
    ),
    // ต้นแบบหน้าเทียบเฟรม (BUGS ข้อ 1057.1 1144)
    ("slow.pics", "https://slow.pics/"),
    ("github.com/McBaws/comp", "https://github.com/McBaws/comp"),
    (
        "jaded-encoding-thaumaturgy.github.io/JET-guide",
        "https://jaded-encoding-thaumaturgy.github.io/JET-guide/",
    ),
    (
        "github.com/TheGreatMcPain/BDSup2SubPlusPlus",
        "https://github.com/TheGreatMcPain/BDSup2SubPlusPlus",
    ),
    // วิธีแยกไฟล์แบบ gMKVExtractGUI (BUGS ข้อ 130 พี่กันสั่ง "เอาอันนี้เข้าขอบคุณด้วยนะ")
    (
        "github.com/Gpower2/gMKVExtractGUI",
        "https://github.com/Gpower2/gMKVExtractGUI",
    ),
    ("kodi.tv", "https://kodi.tv/"),
    ("jellyfin.org", "https://jellyfin.org/"),
    ("claude.ai", "https://claude.ai/"),
    // ที่มาของธีมในหน้าผังไฟล์ (BUGS ข้อ 1181)
    (
        "github.com/primer/primitives",
        "https://github.com/primer/primitives",
    ),
    ("neovim.io", "https://neovim.io/"),
    (
        "github.com/nvim-tree/nvim-tree.lua",
        "https://github.com/nvim-tree/nvim-tree.lua",
    ),
    (
        "github.com/folke/tokyonight.nvim",
        "https://github.com/folke/tokyonight.nvim",
    ),
    (
        "github.com/microsoft/vscode",
        "https://github.com/microsoft/vscode",
    ),
    (
        "github.com/JetBrains/intellij-community",
        "https://github.com/JetBrains/intellij-community",
    ),
    ("monokai.pro", "https://monokai.pro/"),
    ("draculatheme.com", "https://draculatheme.com/"),
    ("nordtheme.com", "https://www.nordtheme.com/"),
    ("catppuccin.com", "https://catppuccin.com/"),
    (
        "github.com/morhetz/gruvbox",
        "https://github.com/morhetz/gruvbox",
    ),
    (
        "ethanschoonover.com/solarized",
        "https://ethanschoonover.com/solarized/",
    ),
    (
        "en.wikipedia.org/wiki/Norton_Commander",
        "https://en.wikipedia.org/wiki/Norton_Commander",
    ),
    ("ffmpeg.org", "https://ffmpeg.org/"),
    (
        "github.com/dubhatervapoursynth/vapoursynth-nnedi3",
        "https://github.com/dubhatervapoursynth/vapoursynth-nnedi3",
    ),
    ("mkvtoolnix.download", "https://mkvtoolnix.download/"),
    ("mediaarea.net", "https://mediaarea.net/en/MediaInfo"),
    ("xiph.org/flac", "https://xiph.org/flac/"),
    ("lame.sourceforge.io", "https://lame.sourceforge.io/"),
    ("opus-codec.org", "https://opus-codec.org/"),
    ("wavpack.com", "https://www.wavpack.com/"),
    ("github.com/nu774/qaac", "https://github.com/nu774/qaac"),
    ("monkeysaudio.com", "https://www.monkeysaudio.com/"),
    ("thbeck.de/Tak", "http://www.thbeck.de/Tak/Tak.html"),
    (
        "github.com/strukturag/libheif",
        "https://github.com/strukturag/libheif",
    ),
    (
        "bitbucket.org/multicoreware/x265_git",
        "https://bitbucket.org/multicoreware/x265_git",
    ),
    ("aomedia.org", "https://aomedia.org/"),
    (
        "videolan.org",
        "https://www.videolan.org/projects/dav1d.html",
    ),
    (
        "chromium.googlesource.com/webm/libwebp",
        "https://chromium.googlesource.com/webm/libwebp",
    ),
    ("microsoft.com", "https://www.microsoft.com/"),
    ("rust-lang.org", "https://www.rust-lang.org/"),
    (
        "github.com/fifonik/FFBitrateViewer",
        "https://github.com/fifonik/FFBitrateViewer",
    ),
    ("claude.com/claude-code", "https://claude.com/claude-code"),
    ("typescriptlang.org", "https://www.typescriptlang.org/"),
    ("vite.dev", "https://vite.dev/"),
    ("crates.io", "https://crates.io/"),
    ("simpleicons.org", "https://simpleicons.org/"),
    ("icons8.com", "https://icons8.com/"),
    ("commons.wikimedia.org", "https://commons.wikimedia.org/"),
    ("tauri.app", "https://tauri.app/"),
    ("react.dev", "https://react.dev/"),
    ("lucide.dev", "https://lucide.dev/"),
    // หน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944.2)
    ("chartjs.org", "https://www.chartjs.org/"),
    ("threejs.org", "https://threejs.org/"),
    (
        "makehumancommunity.org",
        "https://static.makehumancommunity.org/",
    ),
    (
        "sketchfab.com/woman-dress-2",
        "https://sketchfab.com/3d-models/woman-dress-2-750b068dfbcf4a27932ea3d3f742ab9b",
    ),
    (
        "creativecommons.org/licenses/by/4.0",
        "https://creativecommons.org/licenses/by/4.0/",
    ),
    (
        "github.com/sugi2000/jpn-atlas",
        "https://github.com/sugi2000/jpn-atlas",
    ),
    (
        "github.com/image-rs/image",
        "https://github.com/image-rs/image",
    ),
    (
        "fonts.google.com/specimen/Sarabun",
        "https://fonts.google.com/specimen/Sarabun",
    ),
    // ระบบ OCR ซับรูป (แผน OCR ขั้น 12 · BUGS ข้อ 143)
    (
        "github.com/PaddlePaddle/PaddleOCR",
        "https://github.com/PaddlePaddle/PaddleOCR",
    ),
    ("onnxruntime.ai", "https://onnxruntime.ai/"),
    (
        "github.com/tesseract-ocr/tesseract",
        "https://github.com/tesseract-ocr/tesseract",
    ),
    (
        "github.com/LibreOffice/dictionaries",
        "https://github.com/LibreOffice/dictionaries",
    ),
    // ตัวตัดคำไทย (BUGS ข้อ 236.11)
    ("github.com/preedep/kham", "https://github.com/preedep/kham"),
    (
        "github.com/PyThaiNLP/nlpo3",
        "https://github.com/PyThaiNLP/nlpo3",
    ),
    // การ์ดคลังหนังผู้ใหญ่กับฟอนต์หัวข้อที่เพิ่มบนเครื่องคลาวด์รุ่น 0.13.x โดยไม่ได้เติมที่นี่ ปุ่มบนการ์ดขึ้นว่าไม่รู้จักลิงก์ (เทสเจอบนเครื่องบ้าน BUGS ข้อ 500)
    (
        "github.com/stashapp/CommunityScrapers",
        "https://github.com/stashapp/CommunityScrapers",
    ),
    (
        "github.com/metatube-community/metatube-sdk-go",
        "https://github.com/metatube-community/metatube-sdk-go",
    ),
    (
        "github.com/javinizer/Javinizer",
        "https://github.com/javinizer/Javinizer",
    ),
    // พจนานุกรมเสียงอ่านคันจิ (BUGS ข้อ 1035.3)
    (
        "edrdg.org/wiki/index.php/KANJIDIC_Project",
        "https://www.edrdg.org/wiki/index.php/KANJIDIC_Project",
    ),
    // ความหมายภาษาญี่ปุ่นที่ใช้แปลไทย (BUGS ข้อ 1037.6)
    ("ja.wiktionary.org", "https://ja.wiktionary.org/"),
    // ความหมายของคันจิหายาก (BUGS ข้อ 1037.4)
    (
        "unicode.org/charts/unihan.html",
        "https://www.unicode.org/charts/unihan.html",
    ),
    ("cc-cedict.org/wiki/", "https://cc-cedict.org/wiki/"),
    (
        "github.com/javinizer/javinizer-go",
        "https://github.com/javinizer/javinizer-go",
    ),
    ("r18.dev", "https://r18.dev/"),
    ("javdb.com", "https://javdb.com/"),
    ("javbus.com", "https://www.javbus.com/"),
    ("javlibrary.com", "https://www.javlibrary.com/"),
    // เว็บที่ตัวดึงข้อมูลเรียกจริง เพิ่มบนหน้าขอบคุณ (BUGS ข้อ 584.105)
    ("jav321.com", "https://www.jav321.com/"),
    ("libredmm.com", "https://www.libredmm.com/"),
    ("aventertainments.com", "https://www.aventertainments.com/"),
    ("dl.getchu.com", "https://dl.getchu.com/"),
    ("adult.contents.fc2.com", "https://adult.contents.fc2.com/"),
    ("1pondo.tv", "https://www.1pondo.tv/"),
    ("caribbeancom.com", "https://www.caribbeancom.com/"),
    ("my.tokyo-hot.com", "https://my.tokyo-hot.com/"),
    ("heydouga.com", "https://www.heydouga.com/"),
    ("pics.dmm.co.jp", "https://www.dmm.co.jp/"),
    ("xcity.jp", "https://xcity.jp/"),
    ("av-channel.com", "https://www.av-channel.com/"),
    ("minnano-av.com", "https://www.minnano-av.com/"),
    ("av-wiki.net", "https://av-wiki.net/"),
    // เครดิต JavSP ชุดเทสแกะรหัส (BUGS ข้อ 584.137)
    ("github.com/Yuukiy/JavSP", "https://github.com/Yuukiy/JavSP"),
    ("mgstage.com", "https://www.mgstage.com/"),
    (
        "fonts.google.com/specimen/Fraunces",
        "https://fonts.google.com/specimen/Fraunces",
    ),
    (
        "fonts.google.com/specimen/Gloock",
        "https://fonts.google.com/specimen/Gloock",
    ),
    (
        "fonts.google.com/specimen/DM+Serif+Display",
        "https://fonts.google.com/specimen/DM+Serif+Display",
    ),
    (
        "fonts.google.com/specimen/Roboto",
        "https://fonts.google.com/specimen/Roboto",
    ),
    (
        "fonts.google.com/specimen/Roboto+Mono",
        "https://fonts.google.com/specimen/Roboto+Mono",
    ),
    // ฟอนต์อักษรญี่ปุ่น (BUGS ข้อ 1034)
    (
        "learn.microsoft.com/typography/font-list/yu-gothic",
        "https://learn.microsoft.com/typography/font-list/yu-gothic",
    ),
    (
        "fonts.google.com/specimen/Zen+Kaku+Gothic+New",
        "https://fonts.google.com/specimen/Zen+Kaku+Gothic+New",
    ),
    (
        "fonts.google.com/specimen/IBM+Plex+Sans+JP",
        "https://fonts.google.com/specimen/IBM+Plex+Sans+JP",
    ),
    (
        "fonts.google.com/specimen/Shippori+Mincho",
        "https://fonts.google.com/specimen/Shippori+Mincho",
    ),
    (
        "fonts.google.com/specimen/Zen+Old+Mincho",
        "https://fonts.google.com/specimen/Zen+Old+Mincho",
    ),
    // ฟอนต์ของธีมผังไฟล์ (BUGS ข้อ 1305)
    (
        "learn.microsoft.com/typography/font-list/segoe-ui",
        "https://learn.microsoft.com/typography/font-list/segoe-ui",
    ),
    (
        "learn.microsoft.com/typography/font-list/consolas",
        "https://learn.microsoft.com/typography/font-list/consolas",
    ),
    (
        "learn.microsoft.com/typography/font-list/tahoma",
        "https://learn.microsoft.com/typography/font-list/tahoma",
    ),
    (
        "learn.microsoft.com/typography/font-list/microsoft-sans-serif",
        "https://learn.microsoft.com/typography/font-list/microsoft-sans-serif",
    ),
    (
        "fonts.google.com/specimen/Inter",
        "https://fonts.google.com/specimen/Inter",
    ),
    (
        "fonts.google.com/specimen/Cascadia+Mono",
        "https://fonts.google.com/specimen/Cascadia+Mono",
    ),
    (
        "fonts.google.com/specimen/VT323",
        "https://fonts.google.com/specimen/VT323",
    ),
    ("dejavu-fonts.github.io", "https://dejavu-fonts.github.io/"),
    (
        "int10h.org/oldschool-pc-fonts",
        "https://int10h.org/oldschool-pc-fonts/",
    ),
    // ตัวเทสและตัวดูแลโค้ด (BUGS ข้อ 732.1)
    (
        "github.com/rust-lang/rust-clippy",
        "https://github.com/rust-lang/rust-clippy",
    ),
    ("prettier.io", "https://prettier.io/"),
    ("oxc.rs", "https://oxc.rs/"),
    ("playwright.dev", "https://playwright.dev/"),
    ("github.com/casey/just", "https://github.com/casey/just"),
    (
        "github.com/proptest-rs/proptest",
        "https://github.com/proptest-rs/proptest",
    ),
    ("vitest.dev", "https://vitest.dev/"),
    ("fast-check.dev", "https://fast-check.dev/"),
    ("nexte.st", "https://nexte.st/"),
    (
        "github.com/taiki-e/cargo-llvm-cov",
        "https://github.com/taiki-e/cargo-llvm-cov",
    ),
    ("mutants.rs", "https://mutants.rs/"),
    ("rustsec.org", "https://rustsec.org/"),
    (
        "github.com/EmbarkStudios/cargo-deny",
        "https://github.com/EmbarkStudios/cargo-deny",
    ),
    (
        "github.com/bnjbvr/cargo-machete",
        "https://github.com/bnjbvr/cargo-machete",
    ),
    ("knip.dev", "https://knip.dev/"),
    ("jscpd.dev", "https://jscpd.dev/"),
    (
        "github.com/alexheretic/ab-av1",
        "https://github.com/alexheretic/ab-av1",
    ),
    (
        "github.com/acoustid/chromaprint",
        "https://github.com/acoustid/chromaprint",
    ),
    (
        "github.com/Farmadupe/vid_dup_finder_lib",
        "https://github.com/Farmadupe/vid_dup_finder_lib",
    ),
    (
        "github.com/AviSynth/AviSynthPlus",
        "https://github.com/AviSynth/AviSynthPlus",
    ),
    (
        "github.com/vapoursynth/vapoursynth",
        "https://github.com/vapoursynth/vapoursynth",
    ),
    (
        "github.com/ChillFish8/av-denoise",
        "https://github.com/ChillFish8/av-denoise",
    ),
    (
        "github.com/crate-ci/typos",
        "https://github.com/crate-ci/typos",
    ),
];

pub(super) fn thank_url(link: &str) -> Option<&'static str> {
    THANK_LINKS
        .iter()
        .find(|(k, _)| *k == link)
        .map(|(_, u)| *u)
}
