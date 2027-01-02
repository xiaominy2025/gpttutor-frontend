# Process demo playback investigation and recovery

Owner reported an empty Production Process demo on iOS January1,2027 and authorized a targeted fix/redeployment. PR39 starts from verified live PR38 merge `50c6aa68532d896137b8010f935d3405e338a4dd`; implementation source `ad6f74e2b71154455999bdac8f45f8caec9a1bdb`. Latest canonical Playbook v2.9/default-branch blob `d129fdaecffb5b34318fc4a94ed84b6e48acee8a` and root guidance reviewed.

## Diagnosis and boundary

The actual public approved Review4 is intact: 7,768,054bytes, SHA256 `3b44e2e46a3d698c4b4de4b8838b571ffd1c5aa54c23926d0e1d0f062fa8831f`, duration187.333333seconds (3:07). Full HTTP content, MIME and four exact 206 byte ranges pass, including Safari-style bytes0–1 and near-end ranges. Fast-start moov precedes mdat. H.264 High level4/yuv420p progressive + AAC-LC stereo; full public A/V decode completes without error. No re-encoding was justified.

Installed WebKit26 with iPhone13 emulation and Chrome both played the original public Process video through Home→Explore. After publication, actual canvas-decoded frames at5 and155seconds are nonblank and distinct in both engines, beyond HTTP/time-counter checks. See frame images and `actual-video-frame-proof.json`.

The original physical iPhone/ChatGPT in-app condition is **not reproduced and its historical cause remains unknown**. Do not call this a proven codec or CDN repair. WebKit allows embedding apps to apply their own media-action policies; see [WebKit's user-gesture policy](https://webkit.org/blog/6784/new-video-policies-for-ios/) and [Apple's WKWebView policy documentation](https://developer.apple.com/documentation/webkit/wkwebviewconfiguration/mediatypesrequiringuseractionforplayback). Instrumented current initial playback was already inside a trusted click in the available engines, so no speculative activation-timing rewrite was made.

## Targeted change

Process-only visible loading/error state, a44px explicit Play button when paused/not yet playing, and same-origin Open video directly link. Both video and nested source errors are handled; reloading a failed source occurs only when the user deliberately presses Play. Native controls, poster, inline playback, unmuted Watch playback and transcript/focus behavior remain. Exact MP4/poster/transcript bytes/paths and the other five demo interfaces are unchanged. No new player/provider/service, muted workaround, automatic retry, media regeneration, Coach/backend/auth/security change or paid request.

## Focused acceptance

All63 current baseline build hashes reproduced. Three new immutable frontend assets and one HTML replacement;59 existing build assets reused. Four existing queue lifecycle tests passed.

Exact-build isolated and actual hosted Home→Explore checks at1440/390 in WebKit and Chrome pass: Process automatic playback, visible poster/player, manual Play and seek155s, direct-link binding, transcript, keyboard focus/close return, all other five actual media players, no initial player media request or overflow/page errors. Refusal, loading and source-error recovery fixtures pass in both engines. The actual native media source remains the approved public file.

Fixture limits matter: Windows WebKit's native media loader bypasses Playwright network interception. Its pending-play/rejection/source-error tests therefore use explicit promise/event fixtures, not claimed native HTTP failures. Chrome's loading case uses a delayed actual media request. A source-error event verifies the handler/reload UI without claiming the owner's network failed. One fresh hosted context missed the recovery element before final requalification; no original failure payload was retained to assign a cause. The full final hosted matrix is required after invalidation Completed. Physical Safari/iPhone/ChatGPT-in-app and screen-reader certification are unavailable; no user session or account was used.

## Publication and independent rollback

Live https://www.engentlabs.com/explore#process . Direct approved video: https://www.engentlabs.com/engent-release-a/assets/coach-demos/process-review4-20270101/process-3b44e2e46a3d.mp4 . Exact new HTML/asset hashes, S3 versions/ETags and completed scoped invalidation are in `publication-manifest.json` and `production-receipt.json`.

Use existing origin bucket `engentlabs-frontend`, key `releases/engent-release-a/d6ca341656d1a246ca3c2d7d3ce44ca822876949/index.html`. Immediate rollback is prior PR38 HTML VersionId `p1b_FaWb8noT7OuJ_2Wbdey2y4yLilQI`, ETag `9d6915bdc0c4677781acc25c0eb8acec`, SHA256 `2f29565a4319725eff75b83be1b2551a9c2bf0d7ff7ed7bbe79f3bac5a56b9f6`. Exact bytes retained in `rollback-index.html`; every old dependency/media remains.

Verify current release ownership/VersionId/ETag/metadata and protected runtime/master/Coach HTML/distribution state before any rollback; stop on drift. If-Match only this release's current ETag to restore retained HTML bytes and prior content type/cache/metadata, new rollback write ID and AES256. Then issue a fresh scoped invalidation for `/`, `/index.html`, `/explore`, `/explore/*`, `/engent-release-a/`, `/engent-release-a/index.html`; verify prior public hash and protected state. Keep immutable assets; no Coach/backend rollback. Private operator directory retains guarded `publish.py rollback` and `rollback-invalidate`, full journal, snapshots and manifests. No disruptive live rollback rehearsal.
