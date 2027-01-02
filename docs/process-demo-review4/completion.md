# Process Review4 — Production complete

Live Explore: https://www.engentlabs.com/explore#process

Video: https://www.engentlabs.com/engent-release-a/assets/coach-demos/process-review4-20270101/process-3b44e2e46a3d.mp4

Transcript: https://www.engentlabs.com/engent-release-a/assets/coach-demos/process-review4-20270101/process-3b44e2e46a3d.html

Implementation `ca6456fe9e9ed006b89ac2c00c044fbccb4106ef`, PR37 into existing `codex/optimization-production-publication`. Only five values in Process's coachDemos metadata changed. CSS/shared player and all other application source files are unchanged. Clean live PR36 baseline reproduced63 files exactly before editing. Updated build reuses60 files, including byte-identical CSS. Main and lazy Navigator JS hashes change because of the shared entry dependency, not a Navigator behavior change.

Exact approved MP4 SHA256 `3b44e2e46a3d698c4b4de4b8838b571ffd1c5aa54c23926d0e1d0f062fa8831f`,7,768,054bytes,187.333333seconds; displayed3:07. Three immutable Process media assets and two necessary JS bundles uploaded create-only, one conditional HTML promotion, one scoped invalidation `I9FLZL88Q55QTEPAPSZAGFM1E5` Completed. No voice generation or video re-encoding. Burned-in captions remain untouched; no duplicate track.

HTML VersionId `MeUQrvcfvwTY35T2izEB7fNiePqR9u6k`, ETag `"b839399feb7d8dd3e35c7a8102fcd00f"`, SHA256 `611b96882f5ffa298170ef5f0b852223f80f2e2437f8976e38c5881b5487632d`. Every new public asset hash/MIME matches; Process MP4 passed exact206 byte-range verification and immutable cache headers. Public Homepage/Explore/explicit entry HTML matches release.

Actual fresh Guest Home→Explore checks passed1440/390/320: no initial video requests/autoplay,3:07 duration, correct title/benefit, play/pause/seek, desktop fullscreen, close/focus return, keyboard containment, matching transcript and no overflow. Other five modals retain exact prior media/poster/transcript URLs/durations; all15 corresponding S3 versions and public full hashes independently match. All protected Coach HTML, runtime/master and distribution pins unchanged. No backend, authentication, analytics, saved-project, security, routing or Alpha writes. Ordinary existing static delivery/storage only; no new service or separately metered incremental cost.

## Independent rollback

Retain HTML VersionId `vq52g6dK2Mct55i0xb5axvSgXhlRYFIS`, ETag `"aeeac004491f6252e5205ab2d713bf37"`, SHA256 `46892890a2ec27396c1f1f00c9fd9b44a326bf08df9641a3d4404d142f03d1ce`, exact bytes/metadata and all prior immutable media/assets. Private release operator: `python publish.py rollback`, then `python publish.py rollback-invalidate`. Requires exact current ownership/version/ETag and unchanged protected pins; stop on drift. Restores prior shared entry and therefore only this media-selection change; no backend/Coach rollback. No healthy-release rollback was performed.

[Complete receipt and all hashes/versions](production-receipt.json) · [Hosted cases](hosted-browser-QA.json) · [Other-five byte/version proof](other-five-verification.json) · [Desktop](hosted-card-1440.png) · [Mobile](hosted-card-390.png).

Limits: headless viewport verification, not attended physical mobile/Safari or screen-reader acceptance. No redundant authenticated-session, paid AI or analytical tests. Existing captions are burned in. Publication window closed, no remaining release blocker.
