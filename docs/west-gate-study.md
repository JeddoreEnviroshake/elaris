# Elaris west entrance study

The regular game now includes the upgraded bridge, hinged gates, vegetation, trim, forge materials and first-person hands. Approach from X 54, Y 85 facing east. In development only, `?gateDemo=0` selects the original entrance for benchmarking. The hand changes apply in both views. The six wood and stone maps are bundled and precached for offline play. The study uses existing restoration state and leaves the world layout and collision rules intact.

## Repeat the comparison

Run `node node_modules/vite/bin/vite.js --configLoader native --host 127.0.0.1 --port 5196 --strictPort` and, in another terminal, run `node scripts/gate-study.mjs` followed by `node scripts/gate-report.mjs`. Open `tmp/gate/index.html` beside its PNGs and results.json. The harness uses full Playwright Chromium with GPU acceleration. Check the recorded device before comparing runs.

Each new browser context creates an isolated test world. The script stages the fog, fall and forge completion in memory for visual comparisons. This does not test quest progression. The crossing moves the camera and player along a fixed course each frame, bypassing movement input. Daytime, poison fog, Nell, the ruined forge and the rebuilt forge have matched screenshots. Moving characters can vary.

## First desktop run

Chromium, RTX 5080 Laptop GPU, 1440 × 900, Quality, seed 924273. Two original and two demo runs in ABBA order, 180 frame intervals per scene per run. Across the crossing, both versions averaged 59.95 FPS with 16.8 ms at the 95th percentile. Mean reported draw calls rose from 437.9 to 438.1 and triangles from 571,976 to 577,911. Renderer texture count rose from 105 to 121. Four intervals exceeded 25 ms during one original approach sample. No other scene exceeded 25 ms.

Refresh-capped frame intervals do not measure GPU headroom. The 16 additional 256 × 256 RGBA textures with mipmaps would occupy about 5.3 MiB uncompressed, excluding driver overhead. Actual GPU memory was not measured. Before widening the trial, share repeated texture uploads across meshes and measure sustained performance on a physical phone.

## Second desktop run, December 18, 2026

The second study is now the default entrance. It adds scanned wood and stone, shares six texture sources across material instances, and introduces a slate roof, dressed stone arch, crest, ivy, rushes and bridge hardware. Sources are listed in [gateMaterials](../src/three/gateMaterials/README.md). The first demo survives locally in tmp/gate-v2/baseline.ts with its imports rebased for Vite. To reproduce the paired comparison in this workspace, set $env:GATE_BASELINE='v1' in PowerShell before running both scripts above. Without that variable the benchmark compares the unmodified game against the newest demo. Keep the local snapshot for comparisons with v1. The v1 snapshot and both HTML reports live in ignored tmp directories.

The second run used the same hardware, seed, Quality mode, resolution and ABBA sequence. Both versions used the same browser interception and asynchronous WebGL elapsed-time instrumentation. Open tmp/gate-v2/index.html for the images, timings and raw JSON. Each scene has 360 GPU samples per version.

| Scene | FPS, first to second | Median GPU ms, first to second | Intervals over 25 ms, first to second |
|---|---:|---:|---:|
| Approach | 59.95 → 59.95 | 4.76 → 5.10 | 0 → 0 |
| West gate | 59.95 → 59.95 | 4.96 → 5.35 | 0 → 0 |
| Crossing | 59.95 → 59.13 | 5.57 → 5.87 | 0 → 5 |
| Poison fog | 59.95 → 59.95 | 5.30 → 5.84 | 0 → 0 |
| Ruined forge | 59.95 → 58.65 | 3.64 → 3.62 | 0 → 8 |
| Rebuilt forge | 59.95 → 59.95 | 4.49 → 4.12 | 0 → 0 |

Across 2,160 intervals per version, the average went from 59.95 to 59.59 FPS. The 95th percentile stayed at 16.8 ms in every scene. The five slow crossing intervals occurred in the first upgraded run, the eight slow ruin intervals in the second. Neither repeated on both passes. The timings do not isolate the cause.

On the crossing, reported draw calls went from 440.3 to 443.7 and triangles from 577,978 to 599,836. Texture count dropped from 121 to 111. Estimated uncompressed mipmapped storage for study maps rose from 5.3 to 12 MiB assuming one 1024 and five 512 RGBA8 maps. Browsers without bitmap resizing can fall back to full 1K maps. No physical phone or direct VRAM measurements yet.

## River, terrain and outdoor daylight

For the local river comparison, start the regular Vite server on localhost port 5173 and run these commands in PowerShell.

```powershell
$env:GATE_BASELINE='landscape'
node scripts/gate-study.mjs
node scripts/gate-report.mjs
Remove-Item Env:GATE_BASELINE
```

Open [the comparison](http://localhost:5173/tmp/landscape/index.html). Both versions keep the gate and hand upgrades. Development builds accept `?landscape=0` for the previous rendering. The normal game enables the update by default. The river approximates reflected sky and banks using moving normals and a depth mask. It does not render a mirrored copy of the scene. The ground uses [Poly Haven scans](../src/three/riverMaterials/README.md), with normal maps in Quality mode.

The same RTX 5080 Laptop GPU, Quality setting, 1440 × 900 viewport and seed 924273 were used for four passes in ABBA order. Each version averaged 59.95 FPS over 2,160 intervals with 16.8 ms at the 95th percentile and zero intervals above 25 ms. The refresh cap limits this comparison. GPU timings varied between runs, particularly in poison fog.

| View | Median GPU ms before → after | 95th percentile GPU ms before → after |
|---|---:|---:|
| Water | 3.03 → 3.08 | 4.69 → 4.61 |
| Shoreline | 3.48 → 3.26 | 5.06 → 4.85 |
| Grove | 2.29 → 0.71 | 3.94 → 4.18 |
| Approach | 3.69 → 2.53 | 5.93 → 4.48 |
| Crossing | 3.29 → 4.00 | 5.22 → 6.08 |
| Poison fog | 1.42 → 3.00 | 4.92 → 4.91 |
| All samples | 3.11 → 3.10 | 5.09 → 5.01 |

The renderer reported 111 → 116 textures. Two 1024 px colour maps, two 512 px normal maps and a 128 px ripple field with mipmaps add an estimated 13.4 MiB in RGBA8. Normal maps fall back to 1024 px if resizing fails. Actual VRAM use and physical phone performance remain unmeasured.

## Western grove

The normal game uses the new Elaris oaks and ground cover. The shared fern, grass tuft, rock and pebble models also appear elsewhere. The fern, oak, grass and bark maps are original 512 px textures generated with `node scripts/forest-maps.mjs`. Granite reuses the gate scans. Placements, resource states and individual restoration quests are unchanged.

Run the two benchmark scripts above with `$env:GATE_BASELINE='forest'` on localhost port 5173. Development builds accept `?forest=0` for the previous vegetation. Both versions include the upgraded river, daylight and entrance. Open [the grove comparison](http://localhost:5173/tmp/forest/index.html) for screenshots and measurements.

The RTX 5080 Laptop GPU ran Chromium at 1440 × 900 in Quality mode, seed 924273. Four passes in ABBA order measured 2,160 intervals per version. Both averaged 59.95 FPS with a 16.8 ms 95th percentile and no intervals above 25 ms. The browser refresh cap limits FPS comparisons. Median GPU time rose by 0.25 ms overall and the texture count went from 116 to 118. GPU timings varied across passes. Performance on physical phones remains unmeasured.

| View | GPU median ms before → after | GPU p95 ms before → after | Mean triangles before → after |
|---|---:|---:|---:|
| Canopy | 0.44 → 1.11 | 3.73 → 3.65 | 463,144 → 362,116 |
| Shoreline | 3.14 → 3.57 | 4.82 → 5.98 | 532,374 → 442,696 |
| Grove | 1.78 → 1.81 | 3.90 → 4.60 | 467,288 → 366,352 |
| Rock and grass | 2.45 → 2.87 | 4.22 → 4.76 | 499,606 → 392,888 |
| Crossing | 4.23 → 3.98 | 5.73 → 5.39 | 592,908 → 521,635 |
| Poison fog | 0.60 → 1.94 | 4.10 → 4.84 | 470,679 → 369,038 |

## Architecture inside Elaris

With the regular server on localhost port 5173, set `$env:GATE_BASELINE='town'` before running `node scripts/gate-study.mjs` and `node scripts/gate-report.mjs`. Open [the street comparison](http://localhost:5173/tmp/town/index.html). Development builds accept `?townArt=0` for the earlier architecture. Both versions keep the upgraded gate, river and woodland.

The new finishes reuse the gate scans with a separate UV set for the joined meshes. Performance mode skips the extra normal and roughness work. Lampposts, planted boxes and the carved ward follow the existing district and protection project states. Windows, hinges, collision and individual restoration requirements stay unchanged.

Four Chromium passes on the RTX 5080 Laptop GPU at 1440 × 900 in Quality mode used seed 924273. Each version includes 2,520 frame intervals across the church, tavern, market, close joinery, magic shop, main street and poison fog. Main street follows X 65 to 82 at Y 85.

| Metric | Before | After |
|---|---:|---:|
| Average FPS | 59.81 | 59.67 |
| 95th percentile frame interval | 16.8 ms | 16.8 ms |
| Intervals over 25 ms | 6 | 7 |
| Longest interval | 33.8 ms | 100.1 ms |
| Pooled GPU median | 1.37 ms | 3.00 ms |
| GPU 95th percentile | 4.18 ms | 4.74 ms |
| Mean main street triangles | 456,873 | 479,216 |
| Mean main street draw calls | 425.8 | 425.2 |

The successive GPU medians were 3.24 ms before, 3.33 ms after, 0.97 ms after and 0.72 ms before. This large shift within the experiment makes the pooled median an unreliable estimate of added cost. All seven slow upgraded intervals were in the second upgraded run, including 50.1 ms at the tavern window and 100.1 ms at the magic shop. The first pair had no intervals above 25 ms. The cause of the outliers is unknown. No physical phone was benchmarked.

## Residents and pedestrians

With Vite on localhost:5173, run `$env:GATE_BASELINE='people'; node scripts/gate-study.mjs; node scripts/gate-report.mjs` in PowerShell. The local comparison at /tmp/people/index.html pairs the development fallback (?people=0) with the default models. The study checks the crowd geometry and indoor materials before measuring.

Chromium, RTX 5080 Laptop GPU, Quality, 1440 × 900, seed 924273. Each pass samples 180 intervals per view across the street crowd, Elowen, Bram, Mara, Lyra and the main street walk. Two passes per version in before/after/after/before order give 2,160 intervals each.

| Metric | Before | After |
|---|---:|---:|
| Average FPS | 59.78 | 59.81 |
| 95th percentile frame interval | 16.8 ms | 16.8 ms |
| Intervals over 25 ms | 6 | 5 |
| Pooled GPU median | 0.81 ms | 0.93 ms |
| GPU 95th percentile | 4.12 ms | 4.15 ms |
| Mean street crowd triangles | 490,955 | 514,026 |
| Mean street crowd draw calls | 460.0 | 458.4 |

The display capped throughput near 60 FPS. GPU medians by pass were 0.83, 0.98, 0.85 and 0.80 ms. All five upgraded slow frames (33.4–33.5 ms) occurred at Bram on the first upgraded pass. Baseline slow frames occurred at Bram (two) and Mara (four). Neither street view had slow frames. No physical phone was benchmarked.
