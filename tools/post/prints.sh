#!/usr/bin/env bash
# Roda dentro do emulador do CI. $1 = classe de teste, $2 = data e hora do aparelho.
set -u
adb logcat -G 16M
adb shell settings put secure immersive_mode_confirmations confirmed
adb root || true
sleep 5
adb wait-for-device
adb shell settings put global auto_time 0
adb shell settings put global auto_time_zone 0
adb shell setprop persist.sys.timezone America/Sao_Paulo
adb shell date -s "$2" || true
adb shell date
adb shell mkdir -p /sdcard/prints
gradle --no-daemon connectedDebugAndroidTest -Pandroid.testInstrumentationRunnerArguments.class="br.com.lunelli.lulucoreef.$1"; status=$?
adb shell date
adb logcat -d -v raw -s LULUCO_SHOT:*
[ $status -eq 0 ] || adb logcat -d -t 300 '*:E'
mkdir -p "$GITHUB_WORKSPACE/saida"
adb pull /sdcard/prints "$GITHUB_WORKSPACE/saida/" || true
find "$GITHUB_WORKSPACE/saida" -name '*.png' | xargs -r ls -la
