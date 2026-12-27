# Image Joiner for Android

The Android app version of [Image Joiner](https://cachidarren.github.io/image-joiner/): join two or more images
horizontally or vertically, add picture-in-picture overlays, and export as PNG or JPEG — entirely on the phone.

The page UI runs full screen in a WebView from local assets, so it works offline. Native Android code wraps it:

- **Pick images** — the system image picker, with multi-select
- **Save image** — written to `Pictures/Image Joiner` and shown in the gallery (MediaStore, no permissions needed)
- **Share** — Android share sheet with the finished image
- **Copy** — copies the image to the clipboard
- **Colour picker** — a touch-friendly palette sheet in place of `<input type="color">`, which WebView can't show

The app requests no permissions (no internet access).

## Project layout

- `AndroidManifest.xml` — package `com.cachidarren.imagejoiner`, no permissions, one `ImageProvider` for sharing files
- `src/com/cachidarren/imagejoiner/MainActivity.java` — WebView, file chooser, JS bridge (save / share / copy)
- `src/com/cachidarren/imagejoiner/ImageProvider.java` — read-only content provider for shared images
- `res/` — app name, theme, vector icon
- `assets/www/` — the web app (HTML, CSS, JS) served from `https://app.local` by request interception

## Building

This is a plain Android project with no Gradle, AndroidX or Kotlin: Java 8, framework views only.
It is built with `aapt2`, `javac`, D8 (R8), `zipalign` and `apksigner` (minSdk 24, targetSdk 34).
