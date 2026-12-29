# Apex Rally Beta

Version 0.10. Produced by Jack Orville Rose Jr. Made from Apex Rally 3.0 (`JORJ1989F06/games/apex-rally`), which is not changed.

## What was remade

| Part | Before | Now |
| --- | --- | --- |
| Ground, verge, rock | Flat colours with generated noise | Photographed surfaces, evened out and tinted with each rally's own colours, blended by slope, height and wetness |
| Road | Flat colour, generated grain | Photographed gravel, tarmac, snow, sand and mud with wheel tracks, wet shine, cracks and worn paint |
| Trees and plants | Cones, balls and crossed cards | 13 kinds of tree and 6 of undergrowth from photographed leaves on modelled boughs, and a forest beyond the course |
| Landmarks | None | One at every rally, more than 31 m from the road |
| Roadside | Plain start and finish posts | Timing arches, arrow boards, course tape, feather flags, a service park; invented sponsors |
| People, animals, service cars | Boxes | Rounded figures that stand, wave and graze as before |
| Sky | Flat cloud pattern | Clouds with a lit and a shaded side; a low sun no longer whites out the road |
| Colour | ACES | AgX, a light plan for each rally, one grade |
| Menus | Panel in the style of a car dashboard | A survey map of the stage on a plain sheet, two fifths of the screen wide (see DESIGN.md) |

## What was not changed

`tools/compare.sh` compares every file with the original. These are identical, byte for byte: the driving physics, tyres and damage (`physics.js`, `realism.js`), the cars (`car.js`, `coachwork.js`, `parts.js`, `models/`), rivals and points (`rivals.js`), traffic, the 325 cameras, the sound, the film looks, the GPU terrain code and all 8,811 real-road stages (`data/`). Tree and rock counts, and the size of what a car can hit, are the original numbers too.

## Light plan

| Rally | Light | Sun | Sun / sky colour | Haze | The eye goes to | Landmark |
| --- | --- | --- | --- | --- | --- | --- |
| Finland | Low gold sun over the lakes, long pine shadows across the road | 9.5° up, bearing 248° | #ffc48a / #9db8dc | 0.95 | the pale road between dark woods | The lakeside church |
| Sweden | Arctic sunrise: amber light, blue snow shadows, breath in the air | 6.5° up, bearing 118° | #ffcf9f / #9cbcec | 1.0 | the polished blue ruts | The ice hall |
| Monte Carlo | Late light raking the cliffs, the valley already in blue shade | 17° up, bearing 236° | #ffd2a2 / #8fb0e0 | 1.25 | the white edge lines at the hairpins | The hill village |
| Wales | Soft grey light after rain, cloud lying in the trees | 34° up, bearing 190° | #e4e8ea / #c6d0d6 | 1.5 | the shine of the wet road | The ruined castle |
| Kenya | Hard morning sun through hanging red dust | 24° up, bearing 96° | #ffe0b0 / #a8c4e8 | 1.5 | the red road against straw grass | The baobabs and the balloons |
| Greece | White overhead sun, short hard shadows, bleached stone | 64° up, bearing 176° | #fff6e4 / #9fc2f0 | 0.7 | the car: it is the darkest and brightest thing there | The temple |
| Japan | Morning shafts through cedar mist | 21° up, bearing 128° | #fff0cc / #a9cfc4 | 2.0 | the lit gaps between the trunks | The pagoda and the red gates |
| Chile | Pink evening light on the snow of the Andes, violet valleys | 12° up, bearing 285° | #ffb68e / #a4aede | 0.85 | the lit ridge ahead | The mountain observatory |
| Sardinia | Clear sea light, bounce off pale sand | 47° up, bearing 218° | #fff0d6 / #92c4f4 | 0.75 | the turquoise bay and the pale road | The stone tower |
| Iceland | Midnight sun under broken cloud, magenta on black sand | 5.5° up, bearing 338° | #ffb594 / #8fa2d8 | 1.1 | the rim of light on everything | The black church and the geyser |
| West Virginia | Morning fog filling the hollows, sun just over the ridge | 15° up, bearing 102° | #ffe2b8 / #a6c0dc | 2.2 | the road climbing out of the fog | The coal tipple |
| Ohio | Big fair-weather clouds sliding shadows over the fields | 42° up, bearing 205° | #fff2da / #9cc4f2 | 0.8 | the straight road to the grain silos | The round barn and the silos |
| Rhode Island | Pearly sea haze, soft early sun from the water | 19° up, bearing 88° | #fff0d8 / #b4cde4 | 1.6 | the lighthouse | The lighthouse |
| Vermont | Crisp fall morning, leaves lit from behind | 23° up, bearing 132° | #ffe6bc / #9dbde8 | 1.2 | red and gold maples over the road | The white steeple |
| South Dakota | Afternoon sun on banded badlands, storm cloud far off | 29° up, bearing 238° | #ffe4b6 / #9cbcea | 0.9 | the gravel line to the horizon | The wind farm |
| Wyoming | Thin high-plains air, sharp light, deep blue sky | 27° up, bearing 112° | #fff0d2 / #8cb4ee | 0.6 | the lone tower of rock | The lone tower |
| Hawaii | Trade-wind clouds, steamy green light, red earth | 31° up, bearing 92° | #fff2d6 / #96cbe8 | 1.3 | the red road through the green | The lava vent |
| Delaware | Late afternoon over flat marsh, warm and level | 25° up, bearing 246° | #ffeac4 / #a8c8e8 | 1.1 | the pale road through the reeds | The shore towers |
| Washington, D.C. | Clean spring midday, blossom and white stone | 36° up, bearing 168° | #fff2dc / #a2c6f0 | 1.0 | the white obelisk over the trees | The obelisk and the rotunda |
| Greenland | Low cold sun off the icebergs | 10.5° up, bearing 150° | #ffdcb4 / #98bcee | 0.9 | the painted houses | The painted houses and the iceberg |
| Antarctica | A sun that circles low all day, white-out at the edges | 14° up, bearing 200° | #fff0dc / #a2c2ee | 1.2 | the orange station | The research station |
| New Hampshire | Fresh spring light under the White Mountains | 26° up, bearing 146° | #fff0d0 / #9ac2ea | 1.3 | birch trunks at the roadside | The fire lookout |
| I-64 and I-77, West Virginia | Bright open road, sun over the right shoulder | 40° up, bearing 222° | #fff0d8 / #9ec2f0 | 1.0 | the lanes ahead | The arch over the interstate |
| Charleston, WV | River mist and first sun on the gold dome | 12° up, bearing 84° | #ffd6a4 / #a0b8de | 1.7 | the dome below the hill | The gold dome |
| Clendenin, WV | End of a November day along the Elk River | 13° up, bearing 252° | #ffc890 / #9cb0d8 | 1.3 | the lit windows of the town | The river bridge and the coal train |

"Time and weather" still offers the original's 24 hours and weathers in every rally.

## What must stand out, in order

1. The car: a soft edge of sky light all round it
2. The road: always the lightest or the smoothest thing in the picture
3. The next corner: red and white boards, and the pace notes
4. Anything that can be hit
5. The landmark
6. Everything else, which loses strength with distance

"High visibility" turns the edge light up, makes the readouts solid black and frames the pace notes.

## Menus

The style is the survey map a co-driver holds, drawn from the ground of the stage itself. Yellow means "this is where you are", and red means "go". The reasons are in DESIGN.md.

## Graphics levels

| Level | Drawn at up to | Downloads before the first stage |
| --- | --- | --- |
| 4K, no effects (the default on a computer) | 2160p, lowered by itself on a slower card | 8.7 MB |
| Quick | 900p (720p on weak graphics) | 2.9 MB |
| Medium | 1080p | 2.9 MB |
| High | 1440p | 8.7 MB |
| 4K Ultra | 3840 x 2160 | 8.7 MB |

Measured with `tools/sizes.py`: every file the page asked for, with text counted as GitHub Pages sends it (gzip).

### The 29 graphics settings

1. **Graphics level**: Sets the rows below together. Changing one of them by hand shows Custom. In the middle of a stage the scenery is rebuilt and you are put back on the road where you were.
2. **Resolution**: How many pixels are drawn. More is sharper; fewer is faster.
3. **Automatic resolution**: After a slow stage the next one is drawn with fewer pixels, and after a fast one with more. Never in the middle of a stage.
4. **Frame rate limit**: A lower limit keeps a laptop cool and its battery full.
5. **Show frame rate**: Frames a second, in the corner. The F key does the same.
6. **Renderer**: WebGPU is newer and usually faster. WebGL 2 runs everywhere. Changing it reloads the page and ends the stage you are driving.
7. **Smooth edges**: Takes the steps out of slanted lines.
8. **Surface photographs**: The size of the pictures on the ground, the road and the rock.
9. **Sharpness at angles**: Keeps the road crisp far ahead.
10. **Tree detail**: How many branches and boughs a tree near the road has.
11. **Detail distance**: How far away the light tree models take over.
12. **Woods beyond the course**: The forest on the hillsides, where no car can reach.
13. **Grass**: Blades around the car.
14. **Undergrowth**: How far ferns, flowers and bushes are drawn.
15. **Sun shadows**: Sharper shadows that reach farther.
16. **Tree shadows**: Leaves that throw a moving shadow, or a soft shade painted on the ground.
17. **Shade in corners**: Soft dark where things meet: under the car, between stones, along walls.
18. **Reflections**: How strongly paint, glass and wet road mirror the sky.
19. **Glow**: Light that spills from lamps, sun and lava.
20. **Sun glare and rays**: What a low sun does to the lens.
21. **Clouds**: Plain, or with a lit side and a shaded side.
22. **Dust and spray**: How much the wheels throw up.
23. **Rain and snow in the air**: How many drops and flakes are drawn. The grip is the same either way.
24. **Speed blur**: The edges of the picture streak at speed; the car and the road ahead stay sharp.
25. **Brightness**: Lifts or lowers the whole picture. 100% is neutral.
26. **Contrast**: The distance between dark and light.
27. **Colour strength**: From grey to vivid.
28. **Dark corners**: A slight shade towards the edges, as a lens has.
29. **Film look**: 99 film styles from Lemo-Opuscar by Lemomo (LemoLab), adapted as a live filter: github.com/lemomo-ai/lemo-opuscar. Style documents CC BY-NC 4.0, code MIT.

### The other settings

- **Rivals** (Stage page): Eleven drivers set times on every stage. This is how quick they are.
- **Time and weather** (Stage page): Each rally has an hour and a sky of its own. Pick another to drive it at night, in snow, or in a storm. Rain, snow and seasons change the grip.
- **Picture** (Stage page): 3D, or the flat 2D mode with the same views drawn as cut-out pictures.
- **Light versions** (Car page): Every vehicle in a stripped-down version that draws much faster: bolts, badges and other tiny parts are left out, and the wheels still turn and steer.
- **Kind of view** (Camera): 325 views in 3D, including the TV drone. 2D has the same 325 plus 6 flat ones.
- **View** (Camera): While driving, step through all of them with the view buttons. The first view is one press away.
- **Back to the first view** (Camera)
- **Sound** (Sound): Everything on or off.
- **Master** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Engine** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Tyres, gravel and road** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Wind** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Thumps, gear changes, impacts** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Countdown beeps** (Sound): Every category has its own engine, built cylinder by cylinder in its real firing order. Tyres, stones, snow and wind are made live from what the car is doing.
- **Engine heard from** (Sound): Muffled inside the car, open outside it.
- **Even out loud and quiet** (Sound): Lifts what is quiet and holds back what is loud.
- **Silent when the game is hidden** (Sound): Stops the sound when you look at another tab.
- **Test sound** (Sound): On an iPhone or iPad the silent switch may mute the game.
- **Sound defaults** (Sound)
- **Co-driver voice** (Sound): Reads the road aloud: direction, then number, then anything you ought to know.
- **Voice level** (Sound)
- **Speed** (Sound)
- **Timing of the calls** (Sound)
- **Voice** (Sound): The voices this device has.
- **Buttons** (Controls): See every button and stick as the game reads them, and give each action the button you like.
- **Button names** (Controls): Which names the prompts use.
- **Stick dead zone** (Controls): How far the stick moves before anything happens.
- **Steering feel** (Controls): Lower is gentler around the middle. Full lock is always the same.
- **Trigger dead zone** (Controls): For triggers that do not rest at zero.
- **Swap sticks** (Controls): Steer with the right stick, look with the left.
- **Turn the look up and down** (Controls): Pushing the look stick up looks down.
- **Rumble** (Controls): Hits, landings and rough road, where the browser can.
- **Keys** (Controls): Every key can be moved. The first ones are those of the original.
- **All the controls** (Controls)
- **Steer with** (Controls): The slider steers as gently as a stick.
- **Button size** (Controls)
- **Button strength** (Controls): How clearly the buttons show over the road.
- **Left-handed** (Controls): Pedals on the left, steering on the right.
- **High visibility** (Accessibility): A bright edge round the car, brighter corner boards and marker poles, solid black readouts and a frame round the pace notes.
- **Colour vision** (Accessibility): Shifts the colours that are hard to tell apart. Nothing in the game is told by colour alone.
- **Text size** (Accessibility)
- **Readout size** (Accessibility)
- **Show the readouts** (Accessibility): The H key and the View button do the same while driving.
- **Camera shake** (Accessibility): Bumps, landings and hits.
- **Lightning and flashes** (Accessibility): Softens storm lightning and photographers. Nothing in the game flashes more than three times a second.
- **Less motion in the menus** (Accessibility)
- **Speed in** (Game)
- **Ask for the graphics level at each start** (Game): Off: the game starts with the last level.
- **Play offline** (Game)
- **Remove the offline copy** (Game)
- **Save code** (Game): Best times, ghosts, season and settings as a piece of text to keep or to move to another device. Browsers may clear a game’s saves; this one cannot be cleared.
- **Restore from a code** (Game)
- **What drives the car** (Game)
- **Credits and licences** (Game)
- **Graphics back to the level** (Game): Clears everything picked by hand under Graphics.
- **Reset all to default** (Game): Puts every setting back as it was the first time you opened the game: rally, car, camera, graphics, sound, film look and controls. Best times, ghosts and downloaded stages are kept.

## Findings

- `games/shared/pop.js` patches a line of three.js's own shader text. This game draws with three.js node materials, which never contain that line, so the script would do nothing here. The edge light and grading are built into the game instead.
- The original's "Medium" used 4x multisampling. Here Medium uses FXAA, which is lighter; "Smooth edges: Fine" still gives multisampling.
- The frame rate could not be measured: this was built on a computer without a graphics card.

## Tools

- `python3 tools/pack.py` after changing any program file: it writes the list the loading bar counts
- `python3 tools/manifest.py` after changing any file: it writes the list for "Play offline"
- `python3 tools/test.py <address>` runs the tests in Chrome
- `python3 tools/drive.py <address> fin swe ...` drives whole stages with the real controls
