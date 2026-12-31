#!/usr/bin/env bash
# 안드로이드 앱 만들기 [제안 2026-12-17, 게임을 앱 안에 담기·스토어 묶음 2026-12-31]
#   결과: dist-apk/diceknights.apk (휴대폰에 바로 설치), dist-apk/diceknights.aab (구글 플레이에 올리는 묶음)
# 필요: JDK, aapt2, zipalign, apksigner, dalvik-exchange, convert(이미지매직),
#       안드로이드 16 뼈대 파일 ANDROID_JAR (메이븐 org.robolectric:android-all:16-robolectric-13921718)
# 서명 열쇠: APK_KEYSTORE(기본 .apk-key/release.jks, 없으면 새로 만듦, git 제외). 같은 열쇠로 서명해야 앱을 지우지 않고 업데이트할 수 있음.
#       자원 묶기용 안드로이드 13 뼈대 파일 ANDROID_RES_JAR (org.robolectric:android-all:13-robolectric-9030017)
# 사용: ANDROID_JAR=… ANDROID_RES_JAR=… bash tools/build-app.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/android"
OUT="$ROOT/dist-apk"
JAR="${ANDROID_JAR:?안드로이드 뼈대 파일(ANDROID_JAR)이 필요해요}"
# 우분투의 aapt2가 안드로이드 14부터의 자원 표를 읽지 못해, 자원은 13 뼈대로 묶음 (목표 판 번호는 매니페스트의 36 그대로)
RES_JAR="${ANDROID_RES_JAR:-$JAR}"
KEY="${APK_KEYSTORE:-$ROOT/.apk-key/release.jks}"
PASS="${APK_KEY_PASS:-diceknights}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT" "$WORK"/{res,flat,gen,classes,pack/assets,bundle/base/{dex,manifest}}

# 1. 게임 빌드를 앱에 담음 (오프라인 저장용 sw.js는 앱에서 쓰지 않음)
(cd "$ROOT" && npx vite build --outDir "$WORK/www" --emptyOutDir --logLevel error)
rm -f "$WORK/www/sw.js"
mv "$WORK/www" "$WORK/pack/assets/www"

# 2. 아이콘: 화면 밀도별 (예전 폰은 그대로, 새 폰은 오려 쓰는 아이콘의 앞 그림)
cp -r "$SRC/res/." "$WORK/res/"
for d in mdpi:48:72 hdpi:72:108 xhdpi:96:144 xxhdpi:144:216 xxxhdpi:192:288; do
  IFS=: read -r name plain art <<<"$d"
  mkdir -p "$WORK/res/mipmap-$name"
  convert "$ROOT/public/icons/icon-512.png" -resize "${plain}x${plain}" "$WORK/res/mipmap-$name/ic_launcher.png"
  convert "$ROOT/public/icons/icon-512.png" -resize "${art}x${art}" "$WORK/res/mipmap-$name/icon_art.png"
done
aapt2 compile --dir "$WORK/res" -o "$WORK/flat.zip"

# 3. 자원 묶기 (설치 파일용, 스토어 묶음용) + 코드
aapt2 link -I "$RES_JAR" --manifest "$SRC/AndroidManifest.xml" --java "$WORK/gen" --auto-add-overlay -o "$WORK/app.apk" "$WORK/flat.zip"
aapt2 link -I "$RES_JAR" --manifest "$SRC/AndroidManifest.xml" --proto-format --auto-add-overlay -o "$WORK/proto.apk" "$WORK/flat.zip"
javac --release 8 -Xlint:-options -nowarn -d "$WORK/classes" -classpath "$JAR" $(find "$SRC/src" "$WORK/gen" -name '*.java') 2>&1 | grep -v "^Picked up\|^Note:" || true
[ -f "$WORK/classes/io/github/h0623dev/diceknights/MainActivity.class" ] || { echo "코드 번역 실패"; exit 1; }
dalvik-exchange --dex --min-sdk-version=23 --output="$WORK/pack/classes.dex" "$WORK/classes"

if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  keytool -genkeypair -keystore "$KEY" -storepass "$PASS" -keypass "$PASS" -alias diceknights -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Dice Knights" >/dev/null 2>&1
  echo "새 서명 열쇠를 만들었어요: $KEY"
fi

# 4. 설치 파일 (그림은 이미 줄어 있어 그대로 담음)
(cd "$WORK/pack" && zip -q -r -n .webp:.png:.woff2 "$WORK/app.apk" classes.dex assets)
zipalign -f -p 4 "$WORK/app.apk" "$WORK/aligned.apk"
apksigner sign --ks "$KEY" --ks-pass "pass:$PASS" --ks-key-alias diceknights --out "$OUT/diceknights.apk" "$WORK/aligned.apk" 2>&1 | grep -v "^Picked up" || true
apksigner verify "$OUT/diceknights.apk" 2>&1 | grep -v "^Picked up\|^WARNING" || true

# 5. 스토어 묶음: 안드로이드 앱 번들의 정해진 자리에 넣고 서명
B="$WORK/bundle/base"
unzip -q "$WORK/proto.apk" -d "$WORK/proto"
mv "$WORK/proto/AndroidManifest.xml" "$B/manifest/"
mv "$WORK/proto/resources.pb" "$WORK/proto/res" "$B/"
cp "$WORK/pack/classes.dex" "$B/dex/"
cp -r "$WORK/pack/assets" "$B/"
# BundleConfig.pb: 만든 도구 판 번호만 적은 가장 작은 설정 (칸 1 = 도구, 그 안의 칸 2 = 판 번호)
printf '\x0a\x08\x12\x061.18.1' > "$WORK/bundle/BundleConfig.pb"
(cd "$WORK/bundle" && rm -f "$OUT/diceknights.aab" && zip -q -r -D -n .webp:.png:.woff2 "$OUT/diceknights.aab" BundleConfig.pb base)
jarsigner -keystore "$KEY" -storepass "$PASS" -digestalg SHA-256 -sigalg SHA256withRSA "$OUT/diceknights.aab" diceknights >/dev/null 2>&1
jarsigner -verify "$OUT/diceknights.aab" 2>/dev/null | grep -q "jar verified" || { echo "묶음 서명 확인 실패"; exit 1; }
rm -f "$OUT/diceknights.apk.idsig"
du -h "$OUT"/diceknights.*
