# Browser qualification for local fixtures

Two independent synthetic experiments run on standard Ubuntu GitHub-hosted runners. The visual probe uses four original geometric shapes. The offline probe serves generated HTML, CSS, ES modules and a data file from a temporary loopback HTTP server. No product content, game installation, account, deployment or connected service is needed.

## Measurements

- **Offline** changes a stylesheet and a data file without changing their URLs. A mismatched final stylesheet of equal length must reject the entire new installation without a new cache. A valid update must wait for both readers to close. The next offline navigation must use the new data and computed CSS while a sibling scope retains its original content. Altered data and evicted index files must produce 503 at the tested paths without origin requests.
- **Visual** runs 320, 390 and 1440 CSS pixels wide at scale factors 1 and 2, using two palettes. Read back rendered PNGs, sample all four 24 CSS pixel icons, compare each pair of masks, verify unclipped controls and tab through all buttons using Enter and Space. Diagnostic bounds are 44 CSS pixels per control axis, at least 15% of each icon box reaching 3:1 contrast, 90th percentile contrast of at least 4.5:1 and pairwise Jaccard distance of at least 0.20. Those thresholds are fixture regression choices. They do not establish human recognition or conformance to an accessibility standard.

See the pinned workflow for the Playwright version and browser installation. With a matching browser available, set PLAYWRIGHT_MODULE to the absolute path of Playwright's index.mjs and EVIDENCE to a fresh writable output directory. Run each module using Node. The workflow retains summary logs, JSON and the visual screenshots for seven days. The browser manages installation and waiting here. Power loss, automatic cleanup, unrelated applications, native device testing and production release are outside the experiment.
