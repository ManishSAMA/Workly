# Workly Partner (`workly_worker`)

The Android app for workers. Shared code lives in `../workly_core`.

```bash
flutter run                                                        # emulator, API on this PC
flutter run --dart-define=API_BASE_URL=http://192.168.1.20:8000/api/v1   # phone on the same Wi-Fi
flutter build apk --release --dart-define=API_BASE_URL=https://example.com/api/v1
```

An `https://` address makes a **production build**: plain http is blocked and the hidden
"Server address" setting is gone. Any other address makes a demo build.

## Signing

Put your key in `android/key.properties` (already in `.gitignore`; never commit it):

```properties
storeFile=/full/path/to/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Without that file a release build is signed with the debug key. That is fine for a demo, but Google Play
refuses it. Keep a backup of the key: without it you cannot update an app that people have installed.
