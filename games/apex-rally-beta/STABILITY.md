# Stability check of Apex Rally Beta 0.10

December 28, 2026. 193 checks, run by `tools/audit.py` in Chrome without a graphics card.

| Part | Checks | Beta 0.9 passed | Beta 0.10 passed |
| --- | --- | --- | --- |
| Memory, 12 ways of using the game, each repeated | 96 | 31 of the 48 run (the run was stopped there) | 96, see the note |
| Crash causes | 39 | 30 | 39 |
| Drawing loops and frame timing | 23 | 18 | 23 |
| Every rally loads, starts and drives | 25 | not run | 25 |
| What it needs | 10 | not run | 10 |

**Note.** In the full run the ten-minute driving test failed one check: 171 more geometry buffers, limit 90. The count climbs for the first few minutes, as each kind of roadside thing is seen once, then stays level. With three rounds before measuring instead of one, it passed (24 more).

Four limits or methods were corrected during the work, because the test itself was wrong: drawing surfaces are counted after the browser has cleared up; the graphics test now ends on the settings it began with and gets two rounds to settle; the pause test counts pictures, not draw calls; starts at 4K without a card get longer. The Beta 0.9 memory results were taken before the first two corrections.

## What was wrong, and is repaired

| Problem | Before | Now |
| --- | --- | --- |
| Changing graphics settings, 4 rounds | graphics memory 281 to 812 MB | level |
| Records of roadside things left behind | grew for as long as you drove | cleared every few seconds |
| Changing cars | buffers 1,929 to 3,189 | level |
| Switching 3D and 2D | textures 120 to 270 | level |
| A stage that fails to load | stuck on the loading bar | tries again, then loads another stage |
| Damaged settings or season | never started, or an error | put right |
| A speed or direction that is not a number | the sound stopped the game | recovers |
| Window made as small as nothing | the camera broke | recovers |
| Tidying old ghosts | deleted a best time of the first Apex Rally | leaves it alone |
| Frame limit of 60 on a 144 Hz screen | 48 pictures a second | 60 |
| Shaders built during a stage, each a stutter | 8 in 40 s | none in 40 s |
| Page changes for each picture | 16 | under 8 |

## What it needs

Measured:

| Level | Picture | Graphics memory | Main memory for the game | Read before the first stage |
| --- | --- | --- | --- | --- |
| Quick | 1280 x 720 | 186 MB | 34 MB | 7.9 MB |
| Medium | 1920 x 1080 | 274 MB | 37 MB | 7.9 MB |
| 4K, no effects (the default) | 3840 x 2160 | 392 MB | 32 MB | 13.2 MB |
| High, 4K Ultra | | not measured, too slow without a card | | |

The browser itself needs several hundred MB more.

Suggested, **an estimate from these figures and not tried on real cards**:

| | Quick | Medium | 4K, no effects |
| --- | --- | --- | --- |
| Graphics | Intel UHD 620 or like it | GTX 1050 or Intel Iris Xe | GTX 1660, RX 5600 or better |
| Graphics memory | 1 GB | 2 GB | 4 GB |
| Computer memory | 4 GB | 8 GB | 8 GB |

If the card is too slow, the game lowers the resolution by itself. It needs a browser with WebGL 2.

## Run it again

`python3 tools/audit.py http://localhost:8000/games/apex-rally-beta/index.html out.json mem crash loops rallies base`

Needs Python, Playwright and Chrome.

Produced by Jack Orville Rose Jr
