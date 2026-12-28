# How complete is Apex Rally Beta?

Counted from the original's code and data on 26 December 2026. Produced by Jack Orville Rose Jr.

**Level: 2, Playable.** Everything in the original is here and every rally was driven from start to finish. It is not called Complete, because some items below still need a real phone, a real controller or a computer with a graphics card.

| Group | Original | Beta | Verified | How |
| --- | --- | --- | --- | --- |
| Rallies and road maps | 25 | 25 | 25 (100%) | Each one opened, was photographed at Medium with no console error, and one stage of each was driven from the start line to the results page with steering, throttle and brake (`tools/drive.py`) |
| Stages | 60 special, 8,811 real roads | the same | 25 driven, all data identical (`tools/compare.sh`: 0 of 345 files differ) | |
| Vehicles | 135 in 26 classes | the same | Data and models identical (0 of 65 files differ); 1 driven, not all 135 | |
| Driving, tyres, damage, rivals, points, traffic, cameras, sounds | 13 program files | the same | 13 of 13 identical, byte for byte | `tools/compare.sh` |
| Times of day and weather | 24 | 24 | Table identical; rally defaults and Morning seen | |
| Screens | all kept | 12 | 12 (100%) | Chooser, loading, title, stage, season, car, settings, driving, pause, results, controller and keys, credits: photographed |
| Menus with keyboard only | | | All buttons on all 4 pages reachable | `tools/test.py keys` |
| Controller | | | 19 of 19 checks with a simulated controller, from title to credits | `tools/test.py pad` |
| Touch | | | Phone both ways, small phone, tablet: buttons fit, do not overlap, and drive | `tools/test.py touch` |
| Saves | | | Old times come over, old save untouched, save code moves everything, broken saves survive | `tools/test.py save` |
| Pause, resize, lost graphics | | | Checked | `tools/test.py pause lost` |
| Settings | all kept | 88 rows, 29 of them graphics | 5 checked one by one in the running game; every graphics value was traced to the code that uses it | `tools/test.py settings` was not run to the end |

## Built, not verified one by one

- The other settings rows, 4K Ultra in play, the season from first stage to last, and a WebGPU browser (tests ran on WebGL 2)

## Can't test here

- Frame rate: there is no graphics card on the computer that built this
- A real controller, its rumble and its button names
- A real iPhone or iPad

## Gates

No level that cannot be finished, no crash, no lost save, no missing content, no changed driving number, no console error or missing file was found in the runs above.

## Found and left as in the original

- Progress only counts while you follow the road. A car that falls down a hillside onto a lower bend has to go back to where it left (R, or the left stick click).
