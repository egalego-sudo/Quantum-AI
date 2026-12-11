# QUANTUM AI — emulator CI runner requirements

**Creator by Bittu Pandit**

The `android-emulator` job in `.github/workflows/capability-ci.yml` needs a host
that can boot an x86_64 Android 15 emulator. A host without `/dev/kvm` cannot
run the job. This document lists the exact requirements and how to check them.

## Required host resources

| Resource | Requirement |
|---|---|
| CPU | x86_64 with hardware virtualisation |
| KVM | `/dev/kvm` present and readable |
| Android SDK | emulator package and `system-images;android-35;google_apis;x86_64` |
| Memory | 3 GB or more free for the AVD |
| Disk | 8 GB or more free |
| Tools | JDK 17, Gradle 8.9, Node 22, `adb` |

GitHub-hosted `ubuntu-latest` runners satisfy these for public repositories.
A self-hosted runner must also allow the workflow's udev rule step to make
`/dev/kvm` accessible to the runner user.

## Local check

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
./scripts/check-emulator-readiness.sh
```

Exit code 0 means the host can boot the AVD. Exit code 3 lists each missing
item. This check does not start an emulator.

## Prepare an AVD (KVM host only)

```bash
sdkmanager "system-images;android-35;google_apis;x86_64"
avdmanager create avd -n quantum_api35 -k "system-images;android-35;google_apis;x86_64" -d pixel_2
emulator -avd quantum_api35 -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim &
adb wait-for-device
```

Then run the same script the workflow uses:

```bash
bash .github/scripts/run-emulator-tests.sh
```

It waits for `sys.boot_completed=1`, disables animations, dismisses the
keyguard, runs `connectedDebugAndroidTest` with three attempts, fails when no
test case ran, and saves logcat plus report artifacts.

## What already runs without an emulator

- `./scripts/verify-emulator-ci.mjs` checks the workflow and runner script.
- `./gradlew assembleDebugAndroidTest` compiles all instrumentation sources.
- Android unit tests and lint run on the JVM.

These checks do not execute instrumentation tests. A green static check is not
an emulator result.

## Current status

This working copy has no `/dev/kvm`, no emulator package and no system image,
so the real emulator run stays **BLOCKED**. The GitHub-hosted job is already
configured and will run when the branch reaches a pull request.
