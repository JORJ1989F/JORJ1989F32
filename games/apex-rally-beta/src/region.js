// Apex Rally Beta: what makes each rally its own place. LIGHT is the light plan (REMASTER.md explains each entry): the hour,
// where the sun stands, its colour, the sky's fill, the haze and the exposure a rally has on "Rally default". It never
// touches grip or any other number of the driving. FLORA is what grows there.
// Produced by Jack Orville Rose Jr

// el, az: where the sun is, degrees. sunI, hemiI: how strong the sun and the sky are. fogK: haze. fall: how fast the haze thins with height, m
// cloud: how much of the sky; sat, con: the grade; bounce: light off the land; wet: reflections on the road only (looks, not grip)
export const LIGHT = {
  fin: { base: 'sunset', el: 9.5, az: 248, sun: '#ffc48a', sunI: 4.4, hemi: '#9db8dc', hemiI: 0.95, fog: '#dcbf9e', fogK: 0.95, exp: 1.0, mie: 0.74, cloud: 0.46, sat: 1.1, key: 'Low gold sun over the lakes, long pine shadows across the road', focus: 'the pale road between dark woods' },
  swe: { base: 'morning', el: 6.5, az: 118, sun: '#ffcf9f', sunI: 3.6, hemi: '#9cbcec', hemiI: 0.95, fog: '#c6d4ea', fogK: 1.0, exp: 0.95, mie: 0.76, cloud: 0.24, sat: 1.12, key: 'Arctic sunrise: amber light, blue snow shadows, breath in the air', focus: 'the polished blue ruts' },
  mon: { base: 'sunset', el: 17, az: 236, sun: '#ffd2a2', sunI: 4.6, hemi: '#8fb0e0', hemiI: 0.75, fog: '#c4c0cc', fogK: 1.25, exp: 0.92, mie: 0.78, cloud: 0.3, sat: 1.08, key: 'Late light raking the cliffs, the valley already in blue shade', focus: 'the white edge lines at the hairpins' },
  wal: { base: 'noon', el: 34, az: 190, sun: '#e4e8ea', sunI: 1.5, hemi: '#c6d0d6', hemiI: 1.25, fog: '#aebabd', fogK: 1.5, exp: 0.98, mie: 0.6, cloud: 0.9, sat: 1.06, key: 'Soft grey light after rain, cloud lying in the trees', focus: 'the shine of the wet road' },
  ken: { base: 'morning', el: 24, az: 96, sun: '#ffe0b0', sunI: 4.8, hemi: '#a8c4e8', hemiI: 0.7, fog: '#e2c9a6', fogK: 1.5, exp: 0.84, mie: 0.82, cloud: 0.34, sat: 1.12, key: 'Hard morning sun through hanging red dust', focus: 'the red road against straw grass' },
  gre: { base: 'noon', el: 64, az: 176, sun: '#fff6e4', sunI: 5.2, hemi: '#9fc2f0', hemiI: 0.62, fog: '#c9d3dc', fogK: 0.7, exp: 0.68, mie: 0.8, cloud: 0.12, sat: 1.1, key: 'White overhead sun, short hard shadows, bleached stone', focus: 'the car: it is the darkest and brightest thing there' },
  jap: { base: 'morning', el: 21, az: 128, sun: '#fff0cc', sunI: 4.2, hemi: '#a9cfc4', hemiI: 0.9, fog: '#cfdcd2', fogK: 2.0, exp: 0.9, mie: 0.8, cloud: 0.36, sat: 1.08, key: 'Morning shafts through cedar mist', focus: 'the lit gaps between the trunks' },
  chl: { base: 'sunset', el: 12, az: 285, sun: '#ffb68e', sunI: 4.3, hemi: '#a4aede', hemiI: 0.85, fog: '#c9b2bd', fogK: 0.85, exp: 0.98, mie: 0.74, cloud: 0.4, sat: 1.1, key: 'Pink evening light on the snow of the Andes, violet valleys', focus: 'the lit ridge ahead' },
  sar: { base: 'noon', el: 47, az: 218, sun: '#fff0d6', sunI: 5.0, hemi: '#92c4f4', hemiI: 0.75, fog: '#bcd6e8', fogK: 0.75, exp: 0.7, mie: 0.8, cloud: 0.22, sat: 1.16, key: 'Clear sea light, bounce off pale sand', focus: 'the turquoise bay and the pale road' },
  isl: { base: 'sunset', el: 5.5, az: 338, sun: '#ffb594', sunI: 4.2, hemi: '#8fa2d8', hemiI: 0.9, fog: '#b9a6b8', fogK: 1.1, exp: 1.06, mie: 0.72, cloud: 0.58, sat: 1.1, key: 'Midnight sun under broken cloud, magenta on black sand', focus: 'the rim of light on everything' },
  wva: { base: 'morning', el: 15, az: 102, sun: '#ffe2b8', sunI: 4.0, hemi: '#a6c0dc', hemiI: 0.85, fog: '#ced8dc', fogK: 2.2, fall: 60, exp: 0.94, mie: 0.8, cloud: 0.4, sat: 1.08, key: 'Morning fog filling the hollows, sun just over the ridge', focus: 'the road climbing out of the fog' },
  oh: { base: 'noon', el: 42, az: 205, sun: '#fff2da', sunI: 4.8, hemi: '#9cc4f2', hemiI: 0.75, fog: '#c2d4e4', fogK: 0.8, exp: 0.74, mie: 0.8, cloud: 0.6, sat: 1.14, season: 'summer', key: 'Big fair-weather clouds sliding shadows over the fields', focus: 'the straight road to the grain silos' },
  ri: { base: 'morning', el: 19, az: 88, sun: '#fff0d8', sunI: 3.7, hemi: '#b4cde4', hemiI: 0.95, fog: '#d6e0e6', fogK: 1.6, exp: 0.88, mie: 0.78, cloud: 0.52, sat: 1.04, key: 'Pearly sea haze, soft early sun from the water', focus: 'the lighthouse' },
  vt: { base: 'morning', el: 23, az: 132, sun: '#ffe6bc', sunI: 4.6, hemi: '#9dbde8', hemiI: 0.78, fog: '#d8d2c6', fogK: 1.2, exp: 0.86, mie: 0.8, cloud: 0.32, sat: 1.12, season: 'autumn', key: 'Crisp fall morning, leaves lit from behind', focus: 'red and gold maples over the road' },
  sd: { base: 'noon', el: 29, az: 238, sun: '#ffe4b6', sunI: 4.9, hemi: '#9cbcea', hemiI: 0.65, fog: '#d8c8ac', fogK: 0.9, exp: 0.84, mie: 0.82, cloud: 0.5, sat: 1.1, season: 'summer', key: 'Afternoon sun on banded badlands, storm cloud far off', focus: 'the gravel line to the horizon' },
  wy: { base: 'morning', el: 27, az: 112, sun: '#fff0d2', sunI: 5.0, hemi: '#8cb4ee', hemiI: 0.65, fog: '#b8c8da', fogK: 0.6, exp: 0.78, mie: 0.8, cloud: 0.3, sat: 1.08, key: 'Thin high-plains air, sharp light, deep blue sky', focus: 'the lone tower of rock' },
  hi: { base: 'morning', el: 31, az: 92, sun: '#fff2d6', sunI: 4.7, hemi: '#96cbe8', hemiI: 0.85, fog: '#c2dade', fogK: 1.3, exp: 0.78, mie: 0.8, cloud: 0.62, sat: 1.18, key: 'Trade-wind clouds, steamy green light, red earth', focus: 'the red road through the green' },
  de: { base: 'noon', el: 25, az: 246, sun: '#ffeac4', sunI: 4.4, hemi: '#a8c8e8', hemiI: 0.85, fog: '#dcd8c8', fogK: 1.1, exp: 0.86, mie: 0.8, cloud: 0.44, sat: 1.06, season: 'summer', key: 'Late afternoon over flat marsh, warm and level', focus: 'the pale road through the reeds' },
  dc: { base: 'noon', el: 36, az: 168, sun: '#fff2dc', sunI: 4.5, hemi: '#a2c6f0', hemiI: 0.8, fog: '#cbd8e2', fogK: 1.0, exp: 0.78, mie: 0.8, cloud: 0.38, sat: 1.08, season: 'spring', key: 'Clean spring midday, blossom and white stone', focus: 'the white obelisk over the trees' },
  gl: { base: 'morning', el: 10.5, az: 150, sun: '#ffdcb4', sunI: 4.0, hemi: '#98bcee', hemiI: 0.9, fog: '#c4d2e2', fogK: 0.9, exp: 0.88, mie: 0.74, cloud: 0.34, sat: 1.12, key: 'Low cold sun off the icebergs', focus: 'the painted houses' },
  aq: { base: 'noon', el: 14, az: 200, sun: '#fff0dc', sunI: 3.6, hemi: '#a2c2ee', hemiI: 0.9, fog: '#cfdcea', fogK: 1.2, exp: 0.84, mie: 0.76, cloud: 0.3, sat: 1.08, key: 'A sun that circles low all day, white-out at the edges', focus: 'the orange station' },
  nh: { base: 'morning', el: 26, az: 146, sun: '#fff0d0', sunI: 4.5, hemi: '#9ac2ea', hemiI: 0.82, fog: '#cad8dc', fogK: 1.3, exp: 0.84, mie: 0.8, cloud: 0.48, sat: 1.1, season: 'spring', key: 'Fresh spring light under the White Mountains', focus: 'birch trunks at the roadside' },
  wvi: { base: 'noon', el: 40, az: 222, sun: '#fff0d8', sunI: 4.6, hemi: '#9ec2f0', hemiI: 0.72, fog: '#bccddc', fogK: 1.0, exp: 0.76, mie: 0.8, cloud: 0.42, sat: 1.08, season: 'summer', key: 'Bright open road, sun over the right shoulder', focus: 'the lanes ahead' },
  chs: { base: 'morning', el: 12, az: 84, sun: '#ffd6a4', sunI: 4.2, hemi: '#a0b8de', hemiI: 0.9, fog: '#d6cabe', fogK: 1.7, fall: 80, exp: 0.96, mie: 0.78, cloud: 0.3, sat: 1.08, key: 'River mist and first sun on the gold dome', focus: 'the dome below the hill' },
  cln: { base: 'sunset', el: 13, az: 252, sun: '#ffc890', sunI: 4.3, hemi: '#9cb0d8', hemiI: 0.82, fog: '#cdb8a4', fogK: 1.3, exp: 0.98, mie: 0.76, cloud: 0.36, sat: 1.06, season: 'autumn', key: 'End of a November day along the Elk River', focus: 'the lit windows of the town' },
};

// swap: the original's kind of tree -> what stands there now (same trunk size for the car). under: what grows on the verges.
// back: how thick the woods stand beyond the course; grass: blade colours root and tip, how tall, how dry
export const FLORA = {
  fin: { swap: {}, under: ['fern', 'heather', 'shrub', 'fern'], back: 1.2, tall: 0.9 }, swe: { swap: {}, under: [], back: 1.1 },
  mon: { swap: { pine: 'pine' }, under: ['shrub', 'drygrass', 'flowers'], back: 0.8, tall: 0.7 }, wal: { swap: {}, under: ['fern', 'fern', 'shrub'], back: 1.4, tall: 1.0 },
  ken: { swap: {}, under: ['drygrass', 'drygrass', 'shrub'], back: 0.35, tall: 1.5 }, gre: { swap: { pine: 'cypress' }, under: ['shrub', 'drygrass', 'flowers'], back: 0.6, tall: 0.7 },
  jap: { swap: { oak: 'maple' }, extra: ['bamboo'], under: ['fern', 'fern', 'shrub'], back: 1.5, tall: 0.8 }, chl: { swap: {}, under: ['shrub', 'drygrass', 'heather'], back: 0.7, tall: 1.0 },
  sar: { swap: {}, under: ['shrub', 'flowers', 'drygrass', 'shrub'], back: 0.7, tall: 0.8 }, isl: { swap: {}, under: ['heather', 'flowers'], back: 0, tall: 0.6 },
  wva: { swap: {}, under: ['fern', 'shrub', 'flowers'], back: 1.4, tall: 1.0 }, oh: { swap: { birch: 'maple' }, under: ['flowers', 'drygrass', 'shrub'], back: 0.6, tall: 1.3 },
  ri: { swap: {}, under: ['shrub', 'fern', 'flowers'], back: 0.9, tall: 1.0 }, vt: { swap: { oak: 'maple' }, under: ['fern', 'shrub', 'flowers'], back: 1.4, tall: 0.9 },
  sd: { swap: {}, under: ['drygrass', 'drygrass', 'flowers'], back: 0.2, tall: 1.4 }, wy: { swap: {}, under: ['drygrass', 'shrub', 'flowers'], back: 0.4, tall: 0.9 },
  hi: { swap: { eucalyptus: 'palm' }, under: ['fern', 'shrub', 'fern'], back: 1.2, tall: 1.2 }, de: { swap: {}, under: ['drygrass', 'shrub', 'drygrass'], back: 0.7, tall: 1.6 },
  dc: { swap: { birch: 'cherry' }, under: ['flowers', 'shrub'], back: 0.7, tall: 0.6 }, gl: { swap: {}, under: ['heather', 'flowers'], back: 0, tall: 0.5 }, aq: { swap: {}, under: [], back: 0 },
  nh: { swap: {}, under: ['fern', 'flowers', 'shrub'], back: 1.4, tall: 0.9 }, wvi: { swap: {}, under: ['flowers', 'drygrass'], back: 1.3, tall: 0.9 },
  chs: { swap: { birch: 'maple' }, under: ['shrub', 'fern', 'flowers'], back: 1.3, tall: 0.9 }, cln: { swap: { birch: 'maple' }, under: ['fern', 'drygrass', 'shrub'], back: 1.3, tall: 1.0 },
};
