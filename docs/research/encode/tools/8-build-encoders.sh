#!/bin/bash
# คอมไพล์ตัวเข้ารหัสจากซอร์สใน D:\dev\encode-source ผลออกที่ D:\dev\encoders\_built (BUGS ข้อ 1005.2)
# ใช้ bash 8-build-encoders.sh [vvenc svt aom x265] ไม่ใส่ชื่อคือทำครบ · x265 ราว 26 นาที ตัวอื่นตัวละไม่กี่นาที
# เครื่องมือ cmake กับ nasm อยู่ D:\dev\build-tools ตัวคอมไพล์อยู่ D:\VS\BuildTools ที่มาดู vendor/README.md
T=/d/dev/build-tools; export PATH="$T/cmake-4.5.2-windows-x86_64/bin:$T/nasm-3.02:$PATH"
S=/d/dev/encode-source; O=/d/dev/enc-build; W=$(cygpath -m $O); OUT=/d/dev/encoders/_built; mkdir -p $O $OUT
G=(-G "Visual Studio 18 2026" -A x64 -DCMAKE_POLICY_VERSION_MINIMUM=3.5)
src() { cygpath -m "$(find "$S/$1" -maxdepth 4 -name CMakeLists.txt -printf '%d %h\n' | sort -n | head -1 | cut -d' ' -f2-)"; }
make_() { cmake --build "$W/$1" --config Release --parallel 12 "${@:2}"; }

vvenc() { cmake -S "$(src vvenc)" -B $W/vvenc "${G[@]}" -DBUILD_SHARED_LIBS=OFF && make_ vvenc --target vvencapp && cp $S/vvenc/*/bin/release-static/vvencapp.exe $OUT/; }
svt() { cmake -S "$(src svt-av1)" -B $W/svt "${G[@]}" -DBUILD_SHARED_LIBS=OFF -DBUILD_TESTING=OFF && make_ svt && cp $S/svt-av1/*/Bin/Release/SvtAv1EncApp.exe $OUT/; }
aom() { cmake -S "$(src aom)" -B $W/aom "${G[@]}" -DENABLE_TESTS=0 -DENABLE_DOCS=0 -DENABLE_TOOLS=0 && make_ aom --target aomenc && cp $O/aom/Release/aomenc.exe $OUT/; }

# x265 ต้องทำสามรอบแล้วรวม 12 กับ 10 บิตเข้าในตัว 8 บิต
# 🔴 CMake 4.5 ไม่ส่งค่าให้ nasm (NASM_FLAGS ว่าง) ล้มว่าหา x86util.asm ไม่เจอ จึงใส่ค่าเองตาม cmake/CMakeASM_NASMInformation.cmake
x265_one() { # <โฟลเดอร์> <สูงกว่า 8 บิตไหม> <บิต> <ชื่อ namespace> <ค่าเพิ่ม...>
  local X; X=$(src x265)
  cmake -S "$X" -B "$W/$1" "${G[@]}" -DSTATIC_LINK_CRT=ON -DENABLE_SHARED=OFF \
    "-DNASM_FLAGS=-f;win64;-DARCH_X86_64=1;-DHAVE_ALIGNED_STACK=0;-I$X/common/x86/;-DHIGH_BIT_DEPTH=$2;-DBIT_DEPTH=$3;-DX265_NS=$4" "${@:5}" && make_ "$1"
}
x265() {
  x265_one x265-12 1 12 x265_12bit -DHIGH_BIT_DEPTH=ON -DMAIN12=ON -DEXPORT_C_API=OFF -DENABLE_CLI=OFF &&
    x265_one x265-10 1 10 x265_10bit -DHIGH_BIT_DEPTH=ON -DEXPORT_C_API=OFF -DENABLE_CLI=OFF &&
    cp $O/x265-10/Release/x265-static.lib $O/x265-main10.lib && cp $O/x265-12/Release/x265-static.lib $O/x265-main12.lib &&
    x265_one x265-8 0 8 x265 "-DEXTRA_LIB=$W/x265-main10.lib;$W/x265-main12.lib" -DLINKED_10BIT=ON -DLINKED_12BIT=ON &&
    cp $O/x265-8/Release/x265.exe $OUT/
}

bad=0
for n in "${@:-vvenc svt aom x265}"; do for e in $n; do
  t=$SECONDS
  if "$e" > "$O/$e.log" 2>&1; then echo "✅ $e $((SECONDS - t)) วินาที"; else bad=1; echo "❌ $e $((SECONDS - t)) วินาที"; grep -iE 'error|fatal' "$O/$e.log" | head -6; fi
done; done
exit $bad
