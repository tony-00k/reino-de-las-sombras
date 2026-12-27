#!/usr/bin/env bash
# Compila ReinoDeLasSombras-v1.7.apk sin Gradle: aapt2 + javac + d8 +
# zipalign + apksigner. Reutiliza la toolchain ya descargada para el
# APK del juego de MMA (solo lectura; no toca su firma ni archivos).
# El juego completo va en .src/game/ (index.html + assets) con
# guardado local en la app. Subir versión aquí y en el manifiesto
# en cada entrega nueva, con nombre de archivo distinto.
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SRC_DIR")"
TOOLCHAIN="${TOOLCHAIN:-$HOME/workspace/goals/juego-de-mma/files/juego-de-mma-apk/.src/toolchain}"
export JAVA_HOME="${JAVA_HOME:-$TOOLCHAIN/jdk}"
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$TOOLCHAIN/android-sdk}"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$ANDROID_SDK_ROOT/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_SDK_ROOT/platforms/android-34/android.jar"
BUILD="$SRC_DIR/build"
OUT_APK="$PROJECT_DIR/ReinoDeLasSombras-v1.7.apk"
KEYSTORE="$SRC_DIR/reino-de-las-sombras.keystore"
KS_PASS="${KS_PASS:?Define KS_PASS con la contraseña de tu clave de firma}"

# Sincroniza el juego vigente desde el Space y lo empaqueta con
# guardado local (perfil e historial en el móvil, sin servidor).
python3 "$SRC_DIR/prepare-game.py"

if [ ! -f "$SRC_DIR/game/index.html" ]; then
  echo "Falta .src/game/index.html (el juego empaquetado)" >&2
  exit 1
fi

rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$BUILD/res-compiled"

"$BT/aapt2" compile --dir "$SRC_DIR/android/res" -o "$BUILD/res-compiled/res.zip"
"$BT/aapt2" link \
  -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$SRC_DIR/android/AndroidManifest.xml" \
  -A "$SRC_DIR/game" \
  --java "$BUILD/gen" \
  --min-sdk-version 26 --target-sdk-version 34 \
  "$BUILD/res-compiled/res.zip"

find "$SRC_DIR/android/java" "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
"$JAVA_HOME/bin/javac" -source 8 -target 8 -encoding UTF-8 \
  -bootclasspath "$ANDROID_JAR" -classpath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"
"$BT/d8" --release --min-api 26 --lib "$ANDROID_JAR" \
  --output "$BUILD/dex" $(find "$BUILD/classes" -name '*.class')

(cd "$BUILD/dex" && zip -q "$BUILD/unsigned.apk" classes.dex)
"$BT/zipalign" -p -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" \
    -alias reino-de-las-sombras -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -dname "CN=Reino de las Sombras, OU=Personal, O=TONI, L=Madrid, C=ES"
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KS_PASS" --v4-signing-enabled false \
  --out "$OUT_APK" "$BUILD/aligned.apk"

"$BT/apksigner" verify --verbose "$OUT_APK"
"$BT/aapt2" dump badging "$OUT_APK" | sed -n '1,8p'
ls -lh "$OUT_APK"
echo "APK listo: $OUT_APK"
