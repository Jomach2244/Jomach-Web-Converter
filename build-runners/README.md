# Jomach App Studio — Remote Build Runners Setup

This directory contains the real build runner templates that compile user projects into **Android APK/AAB** (Capacitor + Gradle), **iOS IPA** (Capacitor + macOS Xcode), and **Windows EXE** (Electron + `electron-builder`).

Because web app containers run on stateless Linux without Android SDK, macOS Xcode, or Windows NSIS installed, real native compilation is dispatched to isolated OS runners.

## Connecting GitHub Actions Runners (Recommended)

1. Create a GitHub repository (public or private) to serve as your build runner repository.
2. Copy `.github/workflows/jomach-build.yml` from `build-runners/github-actions/jomach-build.yml` into that repository (make sure the default branch is `main` or set `GITHUB_BUILD_REF`).
3. Create a GitHub Fine-Grained Personal Access Token with **Actions: Read & Write** and **Contents: Read** permissions for that repository.
4. Set these server environment variables in AI Studio **Settings → Secrets**:
   - `GITHUB_BUILD_TOKEN` — your GitHub Personal Access Token
   - `GITHUB_BUILD_REPO` — `owner/repo-name` (for example `jomach/app-builder-runners`)
   - `GITHUB_BUILD_WORKFLOW` — `jomach-build.yml` (optional, defaults to `jomach-build.yml`)
   - `GITHUB_BUILD_REF` — `main` (optional, defaults to `main`)

Once configured, the **Build Centre** automatically switches from the Phase 1 Development Adapter to **Live Remote Build Runners**, allowing users to trigger real cloud builds and download the compiled `.apk`, `.aab`, `.ipa`, or `.exe` artifacts.

## Alternative: Self-Hosted HTTP Worker Pools

If you deploy dedicated Capacitor/Gradle (Linux), Xcode (macOS), and Electron (Windows) worker servers, configure:
- `ANDROID_WORKER_URL`
- `IOS_WORKER_URL`
- `WINDOWS_WORKER_URL`
- `WORKER_WEBHOOK_SECRET`
