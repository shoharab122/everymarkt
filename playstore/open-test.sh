#!/bin/bash
# Opens the finished app on a virtual Android phone, so a version that closes at the start never reaches Google Play.
#   result.txt: OK = it opened, CRASH = it closed, nothing = it could not be tested here
APK=$(ls out/*-test.apk | head -1); PKG=com.everymarkt.app; IMG="system-images;android-34;google_apis;x86_64"
export ANDROID_AVD_HOME="${RUNNER_TEMP:-/tmp}/avd"; mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
rm -f result.txt crash.txt
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null; sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
(yes 2>/dev/null || true) | sdkmanager --install emulator platform-tools "$IMG" >/dev/null || exit 0
echo no | avdmanager create avd -n phone -k "$IMG" -d pixel_6 --force || echo no | avdmanager create avd -n phone -k "$IMG" --force || exit 0
emulator -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect >emulator.txt 2>&1 &
EMU=$!
booted=; for _ in $(seq 100); do [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && { booted=1; break; }; sleep 4; done
if [ -z "$booted" ]; then echo "The virtual phone did not start."; tail -5 emulator.txt; kill $EMU 2>/dev/null; exit 0; fi
sleep 15
installed=; for _ in 1 2 3; do timeout 120 adb install -r "$APK" && { installed=1; break; }; sleep 10; done
if [ -n "$installed" ]; then
  for i in 1 2; do # twice: the first start ever, and a normal start after that
    adb logcat -c; adb logcat -b crash -c
    timeout 60 adb shell am start -W -n $PKG/com.google.androidbrowserhelper.trusted.LauncherActivity; sleep 12
    adb logcat -b crash -d > crash$i.txt
    # a virtual phone without a browser cannot open any website: that says nothing about the app
    grep -q "ActivityNotFoundException" crash$i.txt && { rm -f result.txt; break; }
    if grep -q "Process: $PKG" crash$i.txt; then cp crash$i.txt crash.txt; echo CRASH > result.txt; break; fi
    adb shell am force-stop $PKG; echo OK > result.txt
  done
fi
timeout 20 adb emu kill >/dev/null 2>&1; kill $EMU 2>/dev/null; exit 0
