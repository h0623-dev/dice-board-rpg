#!/usr/bin/env bash
# 안드로이드 설치 파일(APK) 만들기 [제안 2026-12-17]
# 필요: JDK, 우분투 패키지 android-sdk-build-tools android-sdk-platform-23 dalvik-exchange apksigner
# 서명 열쇠: APK_KEYSTORE(기본 .apk-key/release.jks, 없으면 새로 만듦, git 제외). 같은 열쇠로 서명해야 앱을 지우지 않고 업데이트할 수 있음.
# 사용: bash tools/build-apk.sh [출력 경로]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/android"
OUT="${1:-$ROOT/dist-apk/diceknights.apk}"
SDK=/usr/lib/android-sdk
JAR="$SDK/platforms/android-23/android.jar"
KEY="${APK_KEYSTORE:-$ROOT/.apk-key/release.jks}"
PASS="${APK_KEY_PASS:-diceknights}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# 아이콘: public/icons/icon-512.png를 화면 밀도별로 줄임
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  mkdir -p "$WORK/res/mipmap-${d%%:*}"
  convert "$ROOT/public/icons/icon-512.png" -resize "${d##*:}x${d##*:}" "$WORK/res/mipmap-${d%%:*}/ic_launcher.png"
done
cp -r "$SRC/res/." "$WORK/res/"

mkdir -p "$WORK/gen" "$WORK/classes" "$(dirname "$OUT")"
aapt package -f -m -J "$WORK/gen" -M "$SRC/AndroidManifest.xml" -S "$WORK/res" -I "$JAR"
javac --release 8 -Xlint:-options -d "$WORK/classes" -classpath "$JAR" $(find "$SRC/src" "$WORK/gen" -name '*.java')
dalvik-exchange --dex --output="$WORK/classes.dex" "$WORK/classes"
# resources.arsc는 압축하지 않음 (안드로이드 11 이상 요구)
aapt package -f -0 arsc -M "$SRC/AndroidManifest.xml" -S "$WORK/res" -I "$JAR" -F "$WORK/app.unaligned.apk"
(cd "$WORK" && aapt add -f app.unaligned.apk classes.dex >/dev/null)
zipalign -f -p 4 "$WORK/app.unaligned.apk" "$WORK/app.aligned.apk"

if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  keytool -genkeypair -keystore "$KEY" -storepass "$PASS" -keypass "$PASS" -alias diceknights -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Dice Knights" >/dev/null 2>&1
  echo "새 서명 열쇠를 만들었어요: $KEY"
fi
apksigner sign --ks "$KEY" --ks-pass "pass:$PASS" --ks-key-alias diceknights --out "$OUT" "$WORK/app.aligned.apk"
apksigner verify "$OUT"
echo "APK: $OUT ($(du -h "$OUT" | cut -f1))"
