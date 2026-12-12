#!/bin/bash
# ตัวตรวจสกิลในโปรเจกต์ (.claude/skills) · ใช้: bash scripts/check-skills.sh
# ที่มา 30 พ.ย. 2569 พี่กันสั่ง "เชื่อมกับสกิลทั้งหมดเหมือนโปรเจคอื่นด้วย" · "เอาเเค่สกิลทำเว็บเรานะ ของ matt ไม่เอา" · "เอาที่ไม่เกี่ยวออก" · "เอา HN ออแก"
# บนคอมพี่กันเทียบกับสกิลกลาง C:\Users\PKH\.claude\skills (สกิลของพี่กันเป็นโฟลเดอร์จริง สกิลของ mattpocock เป็นทางลัดไป .agents)
# บนเครื่องที่ไม่มีสกิลกลาง (เครื่องคลาวด์) ตรวจเฉพาะฝั่งโปรเจกต์
# สกิลกลางเปลี่ยนแล้วคัดลอกทับตามคำสั่งใน CLAUDE.md ก่อนรัน ไม่งั้นข้อเนื้อเหมือนตัวกลางจะแดง
cd "$(dirname "$0")/.." || exit 1
P=.claude/skills
S=/c/Users/PKH/.claude/skills
pass=0; fail=0
# คำส่วนตัวที่ห้ามอยู่ในสกิล (เลข HN เดิม ชื่อบัญชี) อ่านจากไฟล์นอกโปรเจกต์ ~/.claude/private-tokens.txt บรรทัดละคำ
# ห้ามเขียนคำพวกนี้ลงสคริปต์ที่ขึ้นที่เก็บสาธารณะ (เจอ 30 พ.ย. 2569 ก่อน commit) · เครื่องที่ไม่มีไฟล์นี้ข้ามข้อ 6 กับ 10
TOK="$HOME/.claude/private-tokens.txt"
PAT=""; [ -f "$TOK" ] && PAT=$(grep -v "^\s*$" "$TOK" | tr -d "\r" | paste -sd"|" -)
t() { if eval "$2" >/dev/null 2>&1; then echo "✅ $1"; pass=$((pass+1)); else echo "❌ $1 ${3:-}"; fail=$((fail+1)); fi; }

t "1. มีโฟลเดอร์สกิลในโปรเจกต์ และทุกตัวมี SKILL.md" '[ -d $P ] && [ $(ls -1 $P | wc -l) -gt 0 ] && [ $(for d in $P/*/; do [ -f "$d/SKILL.md" ] || echo x; done | wc -l) -eq 0 ]'
t "2. ไม่มีทางลัดในโฟลเดอร์สกิลของโปรเจกต์" '[ $(find $P -type l | wc -l) -eq 0 ]'
t "3. git เก็บไฟล์สกิลครบเท่าไฟล์ในโฟลเดอร์ เป็นไฟล์ธรรมดาทุกไฟล์" '[ $(git ls-files $P | wc -l) -eq $(find $P -type f | wc -l) ] && [ $(git ls-files -s $P | grep -vc "^100644") -eq 0 ]'
# settings.json ขึ้น git ได้ตั้งแต่ BUGS ข้อ 465 (มีแค่ hook ภาษาไทย) แต่ต้องไม่มีค่าตั้งอื่นนอกจาก hooks
t "4. ค่าตั้งส่วนตัวของ Claude ถูกกัน ไฟล์สกิลไม่ถูกกัน settings.json มีแค่ hooks" 'git check-ignore -q .claude/settings.local.json && ! git check-ignore -q $P/working-with-gun/SKILL.md && node -e "const k=Object.keys(JSON.parse(require(\"fs\").readFileSync(\".claude/settings.json\",\"utf8\")));process.exit(k.every(x=>x===\"hooks\")?0:1)"'
t "5. ไม่มีสกิลชุดของ mattpocock ที่รู้จักชื่อ" '[ $(ls -1 $P | grep -cxE "ask-matt|tdd|grilling|grill-me|grill-with-docs|wayfinder|writing-for-agents|diagnosing-bugs|code-review|handoff|claude-handoff|codebase-design|domain-modeling|prototype|research|teach|triage|wizard|implement|to-spec|to-tickets") -eq 0 ]'
if [ -n "$PAT" ]; then t "6. ไม่มีเลข HN เดิมกับชื่อบัญชีในสกิลของโปรเจกต์" '! grep -rqE "$PAT" $P'; else echo "ℹ️ ไม่มี ~/.claude/private-tokens.txt ข้ามข้อ 6"; fi
t "7. ไม่มีอีเมลกับกุญแจในสกิลของโปรเจกต์" '! grep -rqE "[A-Za-z0-9._%+-]+@gmail\.com|sb_secret_[A-Za-z0-9]{8}|sbp_[A-Za-z0-9]{10}|eyJhbGciOi[A-Za-z0-9]{20}|sk-[A-Za-z0-9]{20}|ghp_[A-Za-z0-9]{20}" $P'

if [ -d "$S" ]; then
  real=$(for d in $S/*/; do [ -L "${d%/}" ] || basename "$d"; done | sort | tr '\n' ' ')
  proj=$(ls -1 $P | sort | tr '\n' ' ')
  t "8. สกิลในโปรเจกต์ตรงกับสกิลของพี่กันในตัวกลางทุกชื่อ ไม่ขาดไม่เกิน" '[ "$real" = "$proj" ]' "ตัวกลาง [$real] โปรเจกต์ [$proj]"
  bad=""; for x in $(ls $P); do [ -d "$S/$x" ] && ! diff -rq --strip-trailing-cr "$P/$x" "$S/$x" >/dev/null && bad="$bad $x"; done
  t "9. ทุกสกิลเนื้อเหมือนตัวกลาง (ไม่นับแบบขึ้นบรรทัด)" '[ -z "$bad" ]' "ต่างที่$bad"
  if [ -n "$PAT" ]; then t "10. ตัวกลางก็ไม่มีเลข HN เดิมกับชื่อบัญชี" '! grep -rqE "$PAT" $(for d in $S/*/; do [ -L "${d%/}" ] || echo "$d"; done)'; else echo "ℹ️ ข้ามข้อ 10"; fi
else
  echo "ℹ️ เครื่องนี้ไม่มีสกิลกลาง ข้ามข้อ 8 ถึง 10"
fi
echo "ผ่าน $pass จาก $((pass+fail)) ข้อ"
[ $fail -eq 0 ]
