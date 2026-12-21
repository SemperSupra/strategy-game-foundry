# Browser observation and offline continuity

The [public reference experiment](https://github.com/SemperSupra/oxce-mods/actions/runs/50577795194/job/156063974865) defines 16 cases for observer capability, event channel, research and optional audio. Preserve its row ordering, counts and SHA-256 digest. The renderer receives only the projected presentation and audio switch. It has no access to the original event, observer capability or research flag.

Run `node rdte/observation-browser/observe.mjs --reference` for the deterministic check. Three negative controls introduce a false observation, incorrect caption and an omitted cue. The pinned workflow exercises Chromium, WebKit and Firefox with generated shapes and an offline oscillator. Each case checks actual canvas pixels, captions and rendered audio energy. Each muted/unmuted pair must have identical screenshots in its own browser. Three example frames, version, measurements and source revision are retained per job for seven days.

The second check reuses the [two-reader fixture](../browser-qualification/README.md) with an alternate Playwright browser binding in a temporary module. The original source is pinned by Git blob and is unchanged. Chromium is covered by the [existing run](https://github.com/SemperSupra/strategy-game-foundry/actions/runs/49894088350). Firefox and WebKit independently test installation, waiting, scope isolation, offline reopen and missing-file handling.

Scope is engine-level headless tests on standard Ubuntu runners. These checks cover no physical speakers, mobile OS, user comprehension, assistive technology or deployment.
