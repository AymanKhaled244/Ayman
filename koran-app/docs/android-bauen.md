# Android-APK bauen (geprüft am 22.12.2026 auf Linux, 4 Kerne, 16 GB)

Nie im Repo bauen: `npx expo prebuild` legt `android/` an. Immer in einer Kopie arbeiten.
Zuletzt gebaut: Commit 485d016 (31.12.2026, Grün und Beige, Erkennung typischer Fehler), 102 MB, SHA-256 `ee69b935b758e6c498caa996e596ae7d5bc89f392a643d3d4349b8b99aefefd3`. Nur gebaut und geprüft, nicht gestartet; der Stand davor (c5f8ab0, gleiche Oberfläche) lief als x86_64-Bau im Emulator. Aufnahme und Erkennung dort nicht getestet, auf einem echten Handy noch nicht gestartet.
Die Datei selbst liegt nicht im Repo, Ayman hat sie im Chat bekommen.

## 1. Einmalig: Werkzeuge
Java 21 (`java -version`). SDK in einen eigenen Ordner:
```bash
export ANDROID_HOME=/pfad/sdk ANDROID_USER_HOME=/pfad/android-user GRADLE_USER_HOME=/pfad/gradle-home
mkdir -p $ANDROID_HOME/cmdline-tools && cd $ANDROID_HOME/cmdline-tools
curl -fO https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip
unzip -q commandlinetools-linux-*.zip && mv cmdline-tools latest
yes | latest/bin/sdkmanager --licenses
latest/bin/sdkmanager "platform-tools" "platforms;android-37.0" "platforms;android-36" \
  "build-tools;37.0.0" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
```
Die Versionen stehen in `node_modules/react-native/gradle/libs.versions.toml` (minSdk 24, targetSdk 36, compileSdk 37).

## 2. Kopie und natives Projekt
```bash
mkdir -p /pfad/bau && git -C <repo> archive HEAD:koran-app | tar x -C /pfad/bau
cd /pfad/bau && npm ci --no-audit --no-fund
CI=1 npx expo prebuild -p android --no-install
```

## 3. Bauen
```bash
cd android && NODE_ENV=production CI=1 ./gradlew :app:assembleRelease \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --max-workers=2 \
  -Pkotlin.compiler.execution.strategy=in-process \
  "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g" --console=plain
# Ergebnis: app/build/outputs/apk/release/app-release.apk
```
- Für den Emulator `-PreactNativeArchitectures=x86_64`.
- Erster Bau etwa 25 Minuten, danach 2 bis 12. Mehr Speicher/Worker führte hier zum Abbruch durch den Kernel.
- Antwortet Maven Central mit 429, hilft ein Gradle-Init-Skript mit dem Google-Spiegel derselben Dateien (`maven-central.storage-download.googleapis.com/maven2`).
  Der Spiegel muss an ERSTER Stelle stehen, auch in `pluginManagement` und `buildscript`: Das Plugin-Portal leitet sonst zu Maven Central weiter.

## 4. Prüfen
Mit den Werkzeugen aus `$ANDROID_HOME/build-tools/36.0.0`: `aapt2 dump badging <apk>` (Rechte, SDK-Stufen, ABIs), `apksigner verify --print-certs <apk>`, `zipalign -c -P 16 4 <apk>`.
Danach im Emulator oder auf einem Handy starten.

## 5. Signatur (wichtig)
Die Release-APK ist mit dem ÖFFENTLICHEN Debug-Schlüssel der Expo-Vorlage signiert: Jeder kann damit ein „Update“ dieser App
signieren. Für einen kleinen Testkreis reicht das, für breite Verteilung nicht;
Updates installieren sich darüber, solange derselbe Schlüssel bleibt. Für den Play Store braucht es einen eigenen
Schlüssel (EAS legt ihn an). Beim Wechsel müssen Tester die App einmal deinstallieren (Lernstand geht verloren).
`versionCode` ist lokal immer 1.

## 6. Mit EAS (Cloud)
`npx eas-cli@latest build -p android --profile preview` → installierbare APK; `--profile production` → AAB.

## 7. Emulator ohne KVM
Braucht rund 10 GB frei: Bei vollem Speicher entpackt `sdkmanager` halb und meldet trotzdem nichts (`system.img` muss 3,2 GB haben, `userdata.img` und `vendor.img` müssen da sein). `ANDROID_AVD_HOME=$ANDROID_USER_HOME/avd` setzen.
Nach neuem Symbol, Startbild oder neuer Farbe in `app.json` erst `expo prebuild` wiederholen (danach dauert der Bau etwa 12 Minuten).
`ANDROID_I_WANT_MY_TCG=yes emulator -avd t30 -accel off -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 2560 -cores 3`
(Image `system-images;android-30;aosp_atd;x86_64`; ohne die Variable verweigert der Emulator 37 den Start.)
Start etwa 7 Minuten, eine Auswertung von 13 s Rezitation 10 bis 18 Minuten. Nicht gleichzeitig bauen.
Bleiben Bildschirmfotos schwarz: `adb shell setprop debug.hwui.drawing_enabled 1` und die App neu starten.

## Emulator zeigt nur Schwarz

Das Image `aosp_atd` zeichnet von Haus aus nichts. Nach dem Start einmal: `adb root`, dann `adb shell setprop debug.hwui.drawing_enabled 1` und die App neu öffnen.
