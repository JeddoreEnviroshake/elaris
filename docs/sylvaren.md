# 02 • Sylvaren (2,0)

[49-section plan](../landscapes-plan.md) · **Active** · December 30, 2026

## Step 1 • Survey complete

The west road leaves Verdant Reach at Y 85 and runs straight through Sylvaren. The four-tile corridor is shared by terrain, roads, and resource placement. The west entrance has scattered trees and a long open view. Looking back at X 9, the road opens onto low growth and distant hills. The Arcanum reads clearly straight on, with the two civic plots on either side. The Moonwell is already a tall, luminous silhouette. From its south side, the Arcanum and the crypt entrance are visible in the same view.

### Fixed anchors

| Anchor | Local tile or footprint | What the landscape must preserve |
|---|---|---|
| East–west road | Y 85, X 0–159 | Four-tile through route, both seams, existing stairs and door approaches |
| Sylvaren Arcanum | X 76–82, Y 76–81. Door (78, 81) | Selene’s services, Orin’s blight account, Keeper chapter, Ward Notes, and Lyra’s post-fall visit |
| Apothecary | X 65–71, Y 76–81. Door (67, 81) | Ithren’s civic plot and access lane |
| Lyceum | X 87–93, Y 76–81. Door (89, 81) | Vaela’s civic plot and access lane |
| Moonwell Spire | (102, 102) | Existing discovery, beacon and sightline. Keep this readable as a separate landmark |
| Moonglass Crypt | (129, 81) | Portal, road-facing approach and existing dungeon access |
| Moonbark Survey | Region-wide | Existing timber nodes, Glade Stag habitat and field sites |

Sylvaren uses authored road and settlement positions with seeded resources and field sites. Y 85 was ground across all 160 tiles on the three surveyed seeds. These are fresh survey worlds. A synthetic existing cache and clearing in the west approach provide an area re-entry fixture for subsequent placement checks.

| Seed | Field site anchors |
|---|---|
| 924273 (default) | Ruined Homestead (75, 13), Collapsed Workshop (94, 140), Warden Vault (10, 75) |
| 731 | Ruined Homesteads (62, 121) and (89, 52) |
| 42 | Collapsed Workshop (116, 70), Ruined Homestead (24, 143), Warden Vault (147, 136) |

The default seed’s west vault is visible from the entry, so keep its northern approach open. Before committing any blockout, also check the full site footprint, resource nodes, player buildings and saved clearing keys. Omit or shift the scenery if the existing site needs the space. Check a populated civic save before production art.

### Repeatable views

All use first person and level pitch. The survey fixture writes PNGs for each seed and viewport to `tmp/sylvaren-survey/survey/*-quality-1x`.

| View | X, Y | Yaw |
|---|---|---:|
| West entry from Verdant | 2, 85 | 270° |
| West woods | 36, 85 | 270° |
| Arcanum frontage | 78, 87 | 0° |
| Moonwell and distant precinct | 102, 108 | 0° |
| Crypt approach | 129, 85 | 0° |
| Return toward Verdant | 9, 85 | 90° |

### Baseline

[Survey fixture](../tests/perf/sylvaren-survey.perf.ts). On the default seed, walk with the actual controls from Verdant (99, 85) across the border to Sylvaren’s Arcanum junction at X 78. Turn west there and cross back into Verdant. Captures and other seeds run after timing ends. Per-leg JSON reports browser callback and draw intervals, render CPU submission time, peak draws and triangles, texture and geometry counts, travel cover samples, rebuilds and recorded swap times. The Pixel 7 viewport uses this computer’s GPU.

```powershell
$env:ELARIS_PERF_PORT='5512'
$env:PASS='survey'
$env:SYLVAREN_MODE='quality'
$env:SYLVAREN_RATE='1'
npx.cmd playwright test -c tests/perf/playwright.perf.config.ts sylvaren-survey
```

Use a fresh port for each run. Repeat at 4× with quality and performance. This step adds a test and documentation. The game, shaders, assets and save schema are identical to the Verdant checkpoint. Use the survey measurements as a before reference for the blockout. Full paired acceptance and physical device measurements belong to the first runtime change.

### Measured before any runtime changes

All six browser tests passed. Each row is one route leg. Timing columns use milliseconds and show median / p95 except for the longest draw gap. Geometries and textures are sampled at the end of each leg. Draw intervals are measured between render calls, and render CPU measures submission time. These are separate from display and GPU timing. The fixture is a baseline, so repeat unchanged runs alongside each future blockout comparison.

| Profile | Destination | Callback | Draw interval | Render CPU | Longest draw gap | Callbacks >25 ms | Peak draws | Peak triangles | Geometries / textures | Cover samples / rebuild |
|---|---|---|---|---|---:|---|---:|---:|---|---|
| desktop-performance-4x | 2,0 | 16.7/16.8 | 33.3/38.7 | 12.5/16.1 | 123.3 | 36/1320 | 234 | 351967 | 290/125 | 0/0 |
| desktop-performance-4x | 1,0 | 16.7/16.8 | 33.3/36.4 | 9.8/12.9 | 83.0 | 14/853 | 185 | 232290 | 439/150 | 0/0 |
| desktop-quality-1x | 2,0 | 16.7/16.8 | 16.6/18.1 | 3.9/7.0 | 125.7 | 1/1374 | 447 | 559361 | 315/138 | 0/0 |
| desktop-quality-1x | 1,0 | 16.7/16.8 | 16.6/18.3 | 3.3/4.2 | 28.1 | 0/861 | 394 | 425378 | 464/163 | 0/0 |
| desktop-quality-4x | 2,0 | 16.7/33.4 | 24.0/37.4 | 13.3/23.7 | 156.4 | 408/921 | 446 | 558085 | 315/141 | 0/0 |
| desktop-quality-4x | 1,0 | 16.7/33.4 | 21.9/32.3 | 12.7/19.0 | 74.7 | 233/628 | 395 | 412118 | 400/164 | 0/0 |
| phone-viewport-performance-4x | 2,0 | 16.7/16.8 | 33.3/37.8 | 9.9/12.6 | 103.6 | 30/1331 | 123 | 149662 | 266/106 | 0/0 |
| phone-viewport-performance-4x | 1,0 | 16.7/16.8 | 33.3/36.7 | 7.6/9.5 | 83.9 | 8/856 | 98 | 113528 | 410/125 | 0/0 |
| phone-viewport-quality-1x | 2,0 | 16.7/16.7 | 16.6/18.0 | 2.9/3.8 | 115.5 | 2/1375 | 283 | 266281 | 296/116 | 0/0 |
| phone-viewport-quality-1x | 1,0 | 16.7/16.7 | 16.6/18.1 | 2.3/3.0 | 25.9 | 0/865 | 258 | 230938 | 441/134 | 0/0 |
| phone-viewport-quality-4x | 2,0 | 16.7/33.4 | 19.7/30.4 | 11.1/18.5 | 152.3 | 261/1077 | 281 | 266389 | 296/118 | 0/0 |
| phone-viewport-quality-4x | 1,0 | 16.7/33.4 | 18.4/27.0 | 9.7/14.2 | 73.2 | 120/743 | 258 | 230938 | 441/137 | 0/0 |

The normal-speed eastbound draw gap reached 126 ms on desktop and 116 ms on the phone viewport, with no cover or rebuild. Preserve this result when comparing the blockout so an existing first approach spike is visible in both runs. The synthetic cache retained its 1×1 footprint at (30,91) and both clearing tiles after area re-entry.

## Step 2 • Next

Block out a low canopy along the west approach, with clear road and vault access. Prototype the root passage as a short section of the existing road and use the existing sight distance to reveal the Arcanum between two trunks. Keep the hollow elder and Moonwell visually distinct. Test the return opening toward Verdant from X 9 before placing the sap cups, waterfall, fungi or balcony. Use the same camera positions and perf route. The Arcanum building replacement has a separate plan.
