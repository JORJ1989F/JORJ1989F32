# How the screens of Apex Rally Beta are designed

Produced by Jack Orville Rose Jr. Written December 28, 2026, for Beta 0.10.

- **App:** a rally driving game. The job of every screen is to get you from "which road?" to driving it.
- **Who uses it:** one player on a computer, a TV with a controller, or a phone.
- **Should feel like:** reading the map in the passenger seat, minutes before the start.
- **Not changed:** every feature, setting, keyboard shortcut, controller button and saved time or season. Square corners. Every choice shows a picture of itself where a picture is possible.

## 1. What made the old screens look like any other game

| Screen | Element | File | Problem |
| --- | --- | --- | --- |
| Title | Camera | `src/main.js` | Circled through the trees: the first thing you saw was leaves pressed against the glass |
| Title | Logo, tilted "Beta 0.9" tag, yellow button | `apex.css`, `beta.css` | Floated over the picture with nothing to do with it |
| Level choice | `#choose` | `beta.css` | A small box in the middle of a black screen, words only, although each level looks different |
| Loading | `#boot` | `beta.css` | Black, although a picture of the chosen level was at hand |
| Every menu | `#menu` | `beta.css` | Two thirds of the screen, in the cream, black and orange that many car games use |
| Every menu | Dotted rubber mat | `beta.css` | Pretend material behind the tabs and the footer, no use to anyone |
| Every menu | Slanted tabs and cut corners | `beta.css` | "Racing" shapes put on every button, so none of them stood out |
| Every menu | Orange segment digits | `beta.css` | A pretend dashboard; `-:---` for "no time yet" is hard to read |
| Stage | 25 rally tiles, `.loc` | `beta.css` | Letter codes on brown texture: FIN, ATA, CLN. You could not see where you would be driving |
| Stage | The road itself | none | The one thing you are choosing was not shown at all |
| Season | `#tab-champ` | `beta.css` | Four lines at the top of a big empty page |
| Car | 26 classes | `beta.css` | A block of same-size outlined boxes with words, no cars |
| Settings | Arrows on every row | `src/settings.js` | On and off, seven choices and 0 to 100 all looked the same; no way to see how many choices there were |
| Settings | Explanation column | `beta.css` | A third of the page for one sentence |
| Driving | Readouts | `beta.css` | Orange digits on black with green, yellow and red lamps, all shouting |
| Pause, results | Card on a dimmed picture | `beta.css` | A floating box with a shadow; the Menu button fell off the bottom at 1080p |
| Colours and sizes | Both style sheets | `apex.css`, `beta.css` | 60 KB in two layers, the second undoing the first, about 40 shades with no stated job |

## 2. Direction: the survey map on the co-driver's knee

| Colour | Hex | Its one job |
| --- | --- | --- |
| Sheet | `#fbfcf8` | what everything is printed on |
| Ink | `#16242e` | words, and whatever is chosen |
| Contour | `#b98153` | the shape of the ground, and quiet rules |
| Wood | `#e3efd7` | land without a road, and what the pointer is over |
| Water | `#2b7cb3` | lakes and snow roads |
| Road | `#d3222a` | the stage, and the button that starts it |
| Minor | `#ffd541` | where you are now: focus, the marker on the map, the shift lights |

**Lettering:** Barlow and Barlow Condensed, drawn after California's road signs and number plates. One big thing on each screen, everything else in three sizes.

**Layout:** the sheet takes the left two fifths, the road the rest. On a phone held upright the title takes the bottom third and a menu the lower two thirds. Settings, Accessibility, Menu size makes the sheet wider for anyone who needs it.

**The signature:** the map. It is drawn from the very ground you will drive on: height lines, woods, lakes, the road coloured by its surface, a square for every kilometre, and below it the climb with a tick for every pace note. Drag along it and the picture beside it shows the road at that spot.

**Would it fit another app?** Without the map, the white sheet would. With it, no: nothing on the sheet makes sense unless there is a road to drive. So everything else is kept plain.

## 3. Checked again after the rebuild

| Old problem | Now |
| --- | --- |
| Camera in the leaves | Moves only up and down the road |
| Level choice and loading on black | The picture behind changes to the level you are on |
| Two thirds of the screen | Two fifths (first one third, made wider on December 29) |
| Mat, slants, cut corners, segment digits | Gone |
| Letter codes | A photograph from every rally |
| Road not shown | The map |
| Empty season page | Pictures of the length and the rivals, then the rounds joined by a road |
| Classes in words | A drawing of a car from each class |
| Same control for everything | Switches for two choices, a slider for amounts, ticks that show how many choices there are |
| Menu button off the screen | Always in view |

Removed at the end as decoration: the red frame round the winner's number in the results.

## States

Checked at 1920 x 1080, 3840 x 2160, 390 x 844 and 844 x 390: nothing yet, one stage, 500 stages, names of 90 letters, text at twice the size, high contrast, loading, a stage that fails to load, and levels a phone cannot run.

Start can be pressed while a stage is still being made. The button says "Starting soon" and the race begins when the road is ready.
