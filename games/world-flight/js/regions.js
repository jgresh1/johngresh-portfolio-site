// regions.js — how people build, by part of the world: colours, materials, roofs, how tall, and what hangs on the
// walls and stands on the roofs. Broad strokes, written by hand; the photograph (photo.js) and the map have the last
// word on any one building.
//
// Colours are written as on a screen and kept as light. They are the colours of dusty, weathered walls as a camera
// sees them, not of paint charts.
export const C = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };
const P = (s) => s.split(' ').map((h) => C('#' + h));

// what a roof is covered with (facade.js draws each)
export const COVER = { SHINGLE: 0, PANTILE: 1, SLATE: 2, SEAM: 3, IRON: 4, GRAVEL: 5, MEMBRANE: 6, SLAB: 7, TILE: 8, THATCH: 9, COPPER: 10, TERRACE: 11, STONE: 12 };
// what a wall is made of
export const MAT = { STUCCO: 0, BRICK: 1, STONE: 2, GLASS: 3, METAL: 4, SIDING: 5, CONCRETE: 6, ROUGH: 7, WOOD: 8 };

const W = {
  brickUS: P('78604f 6f564b 836a5b 655049 8b7567 735b4f 988473 695650 857468 7d6a5e'),
  brickUK: P('856c5c 775d50 988570 8f7d62 897062 6e5548 a5937a 80685a'),
  brickNL: P('735a4e 655046 836a5a 5b4841 8b7665 78665a'),
  brickAU: P('9a7a62 8a6350 b09a80 7a5444 a48a6c 90705a c0ab90'),
  brickRaw: P('98715e 906b58 a07c69 87675a a5836c 936f60 a4634c b3765a 8a5a4a'),
  // New York: dark red and brown brick, and as much of it cream, buff and white
  brickNY: P('74483c 663f36 84574a 7e5a4c 5d4138 8f6552 b9a68c c6b698 ab987d a08a72 cbc2b0 d2ccbf 9c8f80 6e5c50'),
  limeNY: P('bcb29c c8bfac aaa08c b5a88e d0c9b9 9e9789'),
  render: P('cbc7bc c1bcb0 b6b1a6 d3cfc5 c8bfa9 bdb2a0 cfcbc4 b2ada4 c6bbaf bcc0be b8bcc0 d2cfca'),
  white: P('dcdad4 d4d2cb cdcbc4 e0ddd5 d0ccc2'),
  siding: P('d3d5d3 cfd0cb c2c6c6 b0b4b4 b9c0c2 9fa5a7 c9c5b8 aab6bc a3aba0 8d8a80 d6d4cc b3aea2 8f9aa2 7f8586 c6c9ca d9dad8 a8a090 6f7a80'),
  sidingN: P('8c3f35 7d3a32 d2c08e d9d7d0 c9a24e 8a8d86 5e6a6c b7b1a4 cfcabd'),
  concrete: P('a9a69f 9c9a94 b4b1a9 918f8a beBAb0 a4a098'),
  stone: P('bfb7a4 b1a993 c8c1b0 a59d87 b6a78e c3b6a5 9f9684'),
  paris: P('cfc8ba c6beae d6d0c3 bbb3a3 cac0ac dcd7cc c0b8a9 b0a899 d2c8b3 a69f93 e0dcd3'),
  med: P('d8cbb0 cdb996 d9c4a0 c9a988 d5b698 dcd3c2 c7b8a4 d0a98a b9a78f e0d9ca'),
  sand: P('b9a78c ab987c c4b398 a08d73 b3a188 c9bba3 9c8a72 bcae98'),
  // Lima: dust over paint; grey plaster, and the walls to the side never painted at all
  lima: P('c9c2b3 d5cfc0 b4aea2 a39e95 cdb68c c4a272 a5b09f 95a9b1 bd9079 b0766a d6cba9 b9c2c3 dcd8cc 989287 c7b9a5 8f8a82'),
  // Cairo: grey-buff with the dust of the desert on it, seldom white, here and there pink, ochre or green
  cairo: P('bfb49f b0a693 cdc4b1 a0988a b9a582 c8beab a9a092 d3ccbc b59c80 958e83 c2a48c b7ad9d aab09c c9b48f d8d3c6 9d9080'),
  latin: P('cfc8ba b9a07e d6c08c a9b8a6 c28f72 9fb0b8 d8d2c4 bda58c c9b59a b07a62 a7a49c'),
  india: P('d2c9b8 d8c39a bfae94 a9b7b4 c99f8e cfc4b4 b7a58e d5d0c4 9fae9a c6b18a a8a298'),
  africa: P('c9b596 b8a384 a99272 cfc3ab c2a27c b0a08a d6ccb8 9e8a70'),
  japan: P('c9c5bb b9b4aa d3cfc6 a8a39a bfb39e 8f8a84 d8d5cd a39684 cbc3b0 7d7873 b5a58e'),
  china: P('c6c1b5 b7b0a3 cfc8b9 a9a196 bfae98 d2cec4 9f988d b9a48c c9bca6'),
  seasia: P('d0c8b8 c7b698 b3bcb0 cbaf90 d8d2c4 a9b3b8 bda48a c5bfb2 cfa88e'),
  panel: P('b9b6ae a9a7a0 c4bfb3 b0a898 bcbab4 c7b99e a3a6a6'),
  // a wall of glass: silvery blue, blue-green, grey, near black, bronze, in about the shares they are built in; the older ones darker
  glass: P('5f7f9b 6d8aa2 547292 6b8498 7a91a2 4d6c88 5a7c98 7f9aac 50707a 5c7a82 49656c 57636d 66717a 4b5663 5f6a74 2a3238 343c46 453a30'),
  glassOld: P('2a3038 353c44 4a4034 3a3128 454f5a 535d66 3c4a4c 4b5a5c 50626e 5a5e62 46586a 2e2a26'),
  metal: P('b9bbb8 aaada9 c4c1b6 9ca5a9 949f92 848a8c a59c8f 767f83 c6c8c5'),
  teak: P('7d6a55 8c7a64 6b5a49 97876f 5c4d40 a08f78'),
  barn: P('7a3b32 6d3a31 5f4538 808382 5c6b5a c2bfb6 8a6f55'),
  tank: P('d0d0cb c1c3c0 b3b6b5 a69f93 8f7663 c9c5b7'),
  civic: P('bfb7a4 c9c2b2 b3ab98 d0cabc a9a08c'),
};
const F = {
  shingle: P('4c4a47 5a5651 414144 676058 575c5f 6d655b 746a5e 50493f 62615e'),
  clay: P('9a6a4e a5745a 8c5e47 ae8262 95694f b08d70 84594a'), clayDark: P('6f4a3c 7a5344 624438 57443c 84594a'),
  slate: P('4d5256 5a5e61 44484c 545758 62615f'), greyTile: P('565b61 484d53 62656a 3f4853 48524c 6b6a68 504a46'),
  seam: P('a8adad babdbb 8f9696 7f898e 8a4a42 647a6a 6f828f c6c8c5'), zinc: P('868d92 7c8489 91979a 757d83 9aa0a2'),
  iron: P('8f8880 7d6a5c 9a9590 735a4a a39e98 85786c 6d5548 b0aca5'), slab: P('9c978d 8b867d aaa498 7f7a72 b5afa2 938b7e'),
  gravel: P('8b8a85 9d9b95 73736f 7f7a72 a5a29a'), membrane: P('b9b8b2 cbc9c2 a2a19c d2d1cb 8d8e8c'), dark: P('55565a 636362 4b4c4f 6f6e6b'), silver: P('a9acad b9bab8 989b9c c6c5c0 a3a19b'),
  terra: P('a1785f 97705a ab8870 8d6a58 b3957f'),
};
export const WALLS = W, ROOFS = F;

// walls: [material, colours, share] in falling order of how common. Houses (`house`) and town blocks (`town`) apart.
// flat: how many houses have flat roofs; hip: how many of the pitched ones are hipped; two: how many have an upstairs;
// pitch: their slope (degrees); eave: how far it hangs over; urban: storeys of an unmeasured building in a built-up
// middle; mans: town blocks with a steep attic roof; bal: balconies; ac: air conditioners on walls; tank: water tanks
// on roofs (0 none, 1 plastic, 2 timber); sun: solar water heaters; dish: satellite dishes; shut: window shutters;
// glass: how many of the tall buildings that nobody described are clad in it; dorm: dormers; chim: chimneys; raw: unfinished top storeys and bare brick; fence: walls and hedges round plots
const D = { glass: 0.45, flat: 0.1, hip: 0.35, two: 0.5, pitch: [22, 34], eave: 0.4, urban: [2, 5], mans: 0.05, bal: 0.4, ac: 0.1, tank: 0, sun: 0, dish: 0.08, shut: 0.05, dorm: 0, chim: 0.3, raw: 0, fence: 0.2, garage: 0.2, panes: 2,
  cover: [[COVER.TILE, F.clay, 1]], deck: [[COVER.GRAVEL, F.gravel, 0.55], [COVER.MEMBRANE, F.membrane, 0.45]], house: [[MAT.STUCCO, W.render, 1]], town: [[MAT.STUCCO, W.render, 0.6], [MAT.CONCRETE, W.concrete, 0.4]], trim: P('e2e0da d2cfc6 c8c4ba') };
const R = {
  usa: { glass: 0.48, old: 0.35, flat: 0.02, hip: 0.35, two: 0.42, pitch: [24, 38], eave: 0.45, urban: [2, 5], mans: 0.02, bal: 0.3, ac: 0, dish: 0.12, shut: 0.32, dorm: 0.16, chim: 0.5, garage: 0.45, fence: 0.25, panes: 1, cover: [[COVER.SHINGLE, F.shingle, 0.94], [COVER.SEAM, F.seam, 0.06]], deck: [[COVER.GRAVEL, F.gravel, 0.4], [COVER.MEMBRANE, F.membrane, 0.45], [COVER.MEMBRANE, F.dark, 0.15]], house: [[MAT.SIDING, W.siding, 0.68], [MAT.BRICK, W.brickUS, 0.27], [MAT.STUCCO, W.render, 0.05]], town: [[MAT.BRICK, W.brickUS, 0.48], [MAT.CONCRETE, W.concrete, 0.2], [MAT.STUCCO, W.render, 0.2], [MAT.STONE, W.stone, 0.12]] },
  uswest: { glass: 0.6, flat: 0.08, hip: 0.5, two: 0.35, pitch: [16, 26], eave: 0.5, urban: [2, 4], shut: 0.1, dorm: 0.03, chim: 0.35, garage: 0.65, fence: 0.45, panes: 1, cover: [[COVER.SHINGLE, F.shingle, 0.6], [COVER.PANTILE, F.clay, 0.4]], house: [[MAT.STUCCO, W.med, 0.72], [MAT.SIDING, W.siding, 0.28]], town: [[MAT.STUCCO, W.render, 0.6], [MAT.CONCRETE, W.concrete, 0.25], [MAT.BRICK, W.brickUS, 0.15]] },
  latin: { glass: 0.34, old: 0.35, flat: 0.62, hip: 0.3, two: 0.5, pitch: [14, 24], eave: 0.35, urban: [2, 5], bal: 0.4, ac: 0.12, tank: 1, dish: 0.15, chim: 0.02, raw: 0.4, fence: 0.6, garage: 0.3, cover: [[COVER.PANTILE, F.clay, 0.5], [COVER.IRON, F.iron, 0.3], [COVER.TILE, F.iron, 0.2]], deck: [[COVER.SLAB, F.slab, 0.75], [COVER.TERRACE, F.terra, 0.25]], house: [[MAT.STUCCO, W.latin, 0.62], [MAT.ROUGH, W.brickRaw, 0.3], [MAT.CONCRETE, W.concrete, 0.08]], town: [[MAT.STUCCO, W.latin, 0.6], [MAT.CONCRETE, W.concrete, 0.28], [MAT.ROUGH, W.brickRaw, 0.12]] },
  nyc: { glass: 0.48, timber: 1, old: 0.3, flat: 0.45, rowFlat: 0.97, hip: 0.3, two: 0.7, pitch: [24, 36], eave: 0.35, urban: [3, 6], mans: 0.03, bal: 0.12, ac: 0.35, dish: 0.12, shut: 0.06, dorm: 0.12, chim: 0.5, garage: 0.2, fence: 0.3, panes: 1, cover: [[COVER.SHINGLE, F.shingle, 0.97], [COVER.SEAM, F.seam, 0.03]], deck: [[COVER.MEMBRANE, F.silver, 0.42], [COVER.MEMBRANE, F.dark, 0.3], [COVER.GRAVEL, F.gravel, 0.28]], house: [[MAT.BRICK, W.brickNY, 0.55], [MAT.SIDING, W.siding, 0.38], [MAT.STUCCO, W.render, 0.07]], town: [[MAT.BRICK, W.brickNY, 0.68], [MAT.STONE, W.limeNY, 0.2], [MAT.CONCRETE, W.concrete, 0.07], [MAT.STUCCO, W.render, 0.05]] },
  andes: { glass: 0.34, flat: 0.92, hip: 0.1, two: 0.6, pitch: [10, 18], eave: 0.1, urban: [2, 5], bal: 0.15, tank: 1, chim: 0, raw: 0.65, fence: 0.3, garage: 0.25, cover: [[COVER.IRON, F.iron, 1]], deck: [[COVER.SLAB, F.slab, 1]], house: [[MAT.STUCCO, W.lima, 0.56], [MAT.ROUGH, W.brickRaw, 0.26], [MAT.CONCRETE, W.concrete, 0.18]], town: [[MAT.STUCCO, W.lima, 0.62], [MAT.CONCRETE, W.concrete, 0.23], [MAT.ROUGH, W.brickRaw, 0.15]] },
  britain: { glass: 0.6, old: 0.6, flat: 0.02, hip: 0.25, two: 0.9, pitch: [32, 42], eave: 0.22, urban: [3, 5], mans: 0.2, bal: 0.2, ac: 0, dish: 0.25, shut: 0.02, dorm: 0.12, chim: 0.85, fence: 0.6, garage: 0.1, cover: [[COVER.SLATE, F.slate, 0.5], [COVER.TILE, F.clayDark, 0.5]], house: [[MAT.BRICK, W.brickUK, 0.68], [MAT.STUCCO, W.white, 0.32]], town: [[MAT.BRICK, W.brickUK, 0.55], [MAT.STONE, W.stone, 0.25], [MAT.STUCCO, W.white, 0.2]] },
  low: { glass: 0.55, old: 0.6, flat: 0.05, hip: 0.25, two: 0.92, pitch: [38, 50], eave: 0.3, urban: [3, 5], mans: 0.25, bal: 0.35, dorm: 0.3, chim: 0.6, fence: 0.5, cover: [[COVER.PANTILE, F.clayDark, 0.55], [COVER.PANTILE, F.clay, 0.25], [COVER.SLATE, F.slate, 0.2]], house: [[MAT.BRICK, W.brickNL, 0.68], [MAT.STUCCO, W.white, 0.32]], town: [[MAT.BRICK, W.brickNL, 0.55], [MAT.STUCCO, W.render, 0.3], [MAT.CONCRETE, W.concrete, 0.15]] },
  nordic: { glass: 0.55, old: 0.5, flat: 0.03, hip: 0.15, two: 0.6, pitch: [28, 40], eave: 0.45, urban: [3, 6], mans: 0.12, bal: 0.45, dorm: 0.15, chim: 0.7, fence: 0.2, cover: [[COVER.TILE, F.clayDark, 0.4], [COVER.SEAM, F.dark, 0.35], [COVER.TILE, F.greyTile, 0.25]], house: [[MAT.WOOD, W.sidingN, 0.8], [MAT.STUCCO, W.white, 0.2]], town: [[MAT.STUCCO, W.med, 0.6], [MAT.BRICK, W.brickNL, 0.25], [MAT.CONCRETE, W.panel, 0.15]] },
  france: { glass: 0.5, old: 0.85, flat: 0.03, hip: 0.25, two: 0.8, pitch: [34, 46], eave: 0.25, urban: [4, 7], mans: 0.8, bal: 0.55, shut: 0.35, dorm: 0.3, chim: 0.75, fence: 0.5, cover: [[COVER.SLATE, F.slate, 0.4], [COVER.TILE, F.clayDark, 0.35], [COVER.PANTILE, F.clay, 0.25]], attic: [[COVER.SEAM, F.zinc, 0.8], [COVER.SLATE, F.slate, 0.2]], house: [[MAT.STUCCO, W.render, 0.75], [MAT.STONE, W.stone, 0.25]], town: [[MAT.STONE, W.paris, 0.7], [MAT.STUCCO, W.paris, 0.22], [MAT.BRICK, W.brickNL, 0.08]] },
  mitte: { glass: 0.55, old: 0.55, flat: 0.03, hip: 0.25, two: 0.85, pitch: [36, 48], eave: 0.5, urban: [3, 6], mans: 0.35, bal: 0.5, shut: 0.15, dorm: 0.3, chim: 0.75, fence: 0.45, cover: [[COVER.PANTILE, F.clay, 0.45], [COVER.PANTILE, F.clayDark, 0.4], [COVER.SLATE, F.slate, 0.15]], house: [[MAT.STUCCO, W.render, 0.85], [MAT.WOOD, W.barn, 0.05], [MAT.BRICK, W.brickNL, 0.1]], town: [[MAT.STUCCO, W.med, 0.75], [MAT.STONE, W.stone, 0.1], [MAT.CONCRETE, W.panel, 0.15]] },
  east: { glass: 0.4, old: 0.35, flat: 0.03, hip: 0.3, two: 0.45, pitch: [28, 42], eave: 0.45, urban: [4, 9], mans: 0.06, bal: 0.6, ac: 0.12, dish: 0.15, chim: 0.7, fence: 0.7, cover: [[COVER.SEAM, F.seam, 0.45], [COVER.IRON, F.dark, 0.25], [COVER.TILE, F.clayDark, 0.3]], house: [[MAT.STUCCO, W.render, 0.45], [MAT.WOOD, W.sidingN, 0.3], [MAT.BRICK, W.brickNL, 0.25]], town: [[MAT.CONCRETE, W.panel, 0.6], [MAT.STUCCO, W.med, 0.25], [MAT.BRICK, W.brickNL, 0.15]] },
  south: { glass: 0.4, old: 0.75, flat: 0.1, hip: 0.3, two: 0.75, pitch: [17, 26], eave: 0.4, urban: [4, 7], mans: 0.03, bal: 0.75, ac: 0.35, dish: 0.35, sun: 0.1, shut: 0.45, dorm: 0.02, chim: 0.45, fence: 0.6, cover: [[COVER.PANTILE, F.clay, 0.95], [COVER.TILE, F.clayDark, 0.05]], deck: [[COVER.TERRACE, F.terra, 0.4], [COVER.GRAVEL, F.gravel, 0.35], [COVER.SLAB, F.slab, 0.25]], house: [[MAT.STUCCO, W.med, 0.85], [MAT.STONE, W.stone, 0.15]], town: [[MAT.STUCCO, W.med, 0.8], [MAT.STONE, W.stone, 0.1], [MAT.BRICK, W.brickNL, 0.1]] },
  levant: { glass: 0.35, old: 0.7, flat: 0.9, hip: 0.4, two: 0.6, pitch: [16, 24], eave: 0.3, urban: [2, 6], bal: 0.6, ac: 0.4, tank: 1, sun: 0.35, dish: 0.55, chim: 0.02, raw: 0.4, fence: 0.7, cover: [[COVER.PANTILE, F.clay, 1]], deck: [[COVER.SLAB, F.slab, 0.9], [COVER.TERRACE, F.terra, 0.1]], house: [[MAT.STUCCO, W.sand, 0.6], [MAT.ROUGH, W.brickRaw, 0.22], [MAT.CONCRETE, W.sand, 0.18]], town: [[MAT.STUCCO, W.sand, 0.55], [MAT.ROUGH, W.brickRaw, 0.28], [MAT.CONCRETE, W.concrete, 0.17]] },
  desert: { glass: 0.3, flat: 0.985, hip: 0.4, two: 0.6, pitch: [12, 18], eave: 0.2, urban: [3, 8], bal: 0.5, ac: 0.45, tank: 1, sun: 0.02, dish: 0.6, chim: 0, raw: 0.45, fence: 0.8, cover: [[COVER.PANTILE, F.clay, 1]], deck: [[COVER.SLAB, F.slab, 1]], house: [[MAT.STUCCO, W.sand, 0.62], [MAT.ROUGH, W.brickRaw, 0.22], [MAT.CONCRETE, W.sand, 0.16]], town: [[MAT.STUCCO, W.sand, 0.6], [MAT.ROUGH, W.brickRaw, 0.24], [MAT.CONCRETE, W.concrete, 0.16]] },
  india: { glass: 0.3, flat: 0.82, hip: 0.35, two: 0.55, pitch: [14, 24], eave: 0.45, urban: [3, 6], bal: 0.6, ac: 0.3, tank: 1, dish: 0.35, chim: 0, raw: 0.35, fence: 0.5, cover: [[COVER.IRON, F.iron, 0.6], [COVER.PANTILE, F.clayDark, 0.4]], deck: [[COVER.SLAB, F.slab, 0.9], [COVER.TERRACE, F.terra, 0.1]], house: [[MAT.STUCCO, W.india, 0.62], [MAT.ROUGH, W.brickRaw, 0.3], [MAT.CONCRETE, W.concrete, 0.08]], town: [[MAT.STUCCO, W.india, 0.75], [MAT.CONCRETE, W.concrete, 0.2], [MAT.ROUGH, W.brickRaw, 0.05]] },
  japan: { glass: 0.5, slim: 1, flat: 0.16, hip: 0.4, two: 0.88, pitch: [22, 30], eave: 0.5, urban: [3, 9], bal: 0.8, ac: 0.55, tank: 0, dish: 0.2, chim: 0, fence: 0.6, cover: [[COVER.PANTILE, F.greyTile, 0.45], [COVER.SLATE, F.greyTile, 0.4], [COVER.SEAM, F.dark, 0.15]], deck: [[COVER.SLAB, F.slab, 0.5], [COVER.MEMBRANE, F.membrane, 0.5]], house: [[MAT.SIDING, W.japan, 0.6], [MAT.STUCCO, W.japan, 0.4]], town: [[MAT.CONCRETE, W.japan, 0.45], [MAT.STUCCO, W.japan, 0.4], [MAT.STONE, W.concrete, 0.15]] },
  china: { glass: 0.52, slim: 1, flat: 0.5, hip: 0.02, two: 0.6, pitch: [20, 28], eave: 0.3, urban: [4, 9], bal: 0.7, ac: 0.7, tank: 0, sun: 0.4, chim: 0.02, fence: 0.6, cover: [[COVER.PANTILE, F.greyTile, 0.5], [COVER.PANTILE, F.clay, 0.35], [COVER.IRON, F.seam, 0.15]], deck: [[COVER.SLAB, F.slab, 0.85], [COVER.MEMBRANE, F.dark, 0.15]], house: [[MAT.STUCCO, W.china, 0.55], [MAT.BRICK, W.brickNL, 0.45]], town: [[MAT.STUCCO, W.china, 0.6], [MAT.CONCRETE, W.panel, 0.4]] },
  seasia: { glass: 0.45, flat: 0.2, hip: 0.4, two: 0.55, pitch: [20, 32], eave: 0.6, urban: [2, 5], bal: 0.5, ac: 0.4, tank: 1, dish: 0.25, chim: 0, raw: 0.1, fence: 0.5, cover: [[COVER.PANTILE, F.clay, 0.5], [COVER.IRON, F.iron, 0.4], [COVER.PANTILE, F.greyTile, 0.1]], deck: [[COVER.SLAB, F.slab, 1]], house: [[MAT.STUCCO, W.seasia, 0.8], [MAT.WOOD, W.teak, 0.1], [MAT.CONCRETE, W.concrete, 0.1]], town: [[MAT.STUCCO, W.seasia, 0.7], [MAT.CONCRETE, W.concrete, 0.3]] },
  africa: { glass: 0.3, flat: 0.12, hip: 0.45, two: 0.15, pitch: [12, 22], eave: 0.4, urban: [2, 5], bal: 0.3, ac: 0.15, tank: 1, dish: 0.25, chim: 0, raw: 0.2, fence: 0.6, cover: [[COVER.IRON, F.iron, 0.85], [COVER.PANTILE, F.clay, 0.15]], deck: [[COVER.SLAB, F.slab, 1]], house: [[MAT.STUCCO, W.africa, 0.7], [MAT.ROUGH, W.africa, 0.3]], town: [[MAT.STUCCO, W.africa, 0.65], [MAT.CONCRETE, W.concrete, 0.35]] },
  sahel: { glass: 0.2, flat: 0.55, hip: 0.4, two: 0.08, pitch: [10, 18], eave: 0.25, urban: [2, 4], tank: 1, dish: 0.25, chim: 0, raw: 0.2, fence: 0.8, cover: [[COVER.IRON, F.iron, 1]], deck: [[COVER.SLAB, W.africa, 1]], house: [[MAT.STUCCO, W.africa, 1]], town: [[MAT.STUCCO, W.africa, 0.7], [MAT.CONCRETE, W.concrete, 0.3]] },
  aus: { glass: 0.7, flat: 0.03, hip: 0.7, two: 0.28, pitch: [20, 28], eave: 0.55, urban: [2, 5], bal: 0.4, ac: 0.1, dish: 0.15, dorm: 0.02, chim: 0.2, fence: 0.7, garage: 0.55, cover: [[COVER.TILE, F.clay, 0.45], [COVER.TILE, F.greyTile, 0.25], [COVER.SEAM, F.seam, 0.3]], house: [[MAT.BRICK, W.brickAU, 0.68], [MAT.SIDING, W.siding, 0.18], [MAT.STUCCO, W.render, 0.14]], town: [[MAT.BRICK, W.brickAU, 0.35], [MAT.CONCRETE, W.concrete, 0.35], [MAT.STUCCO, W.render, 0.3]] },
};
R.nile = { ...R.desert, like: 'desert', raw: 0.6, house: [[MAT.ROUGH, W.brickRaw, 0.42], [MAT.STUCCO, W.cairo, 0.42], [MAT.CONCRETE, W.concrete, 0.16]], town: [[MAT.STUCCO, W.cairo, 0.56], [MAT.ROUGH, W.brickRaw, 0.26], [MAT.CONCRETE, W.concrete, 0.18]] };
R.usa.timber = 1;
for (const k in R) { R[k] = { ...D, ...R[k] }; R[k].name = k; R[k].like ??= k; R[k].attic ??= R[k].cover; }
export const REGIONS = R;

export function region(lat, lon) {
  const box = (a, b, c, d) => lat >= a && lat <= b && lon >= c && lon <= d;
  if (box(-24, 5, -82, -66) && lon < -66 - Math.max(0, -lat - 14) * 0.3) return R.andes;                      // Ecuador, Peru, Bolivia
  if (lat < 25.5 ? box(-56, 25.5, -120, -32) : box(25.5, 31, -115, -100)) return R.latin;
  if (box(24, 49, -125, -109)) return R.uswest;
  if (box(40.55, 40.93, -74.1, -73.72)) return R.nyc;
  if (box(24, 72, -170, -50)) return R.usa;
  if (box(18, 23, -161, -154)) return R.uswest;                                                               // Hawaii
  if (box(49.9, 61, -11, 1.8)) return R.britain;
  if (box(50.4, 54.2, 1.8, 7.2)) return R.low;
  if (box(54.6, 72, -25, 32)) return R.nordic;
  if (box(43.3, 51.2, -5, 6.4)) return R.france;
  if (box(45.6, 55, 5, 19)) return R.mitte;
  if (box(47, 72, 19, 180) || box(43.3, 47, 26, 46)) return lat < 55 && lon < 24.2 ? R.mitte : R.east;
  if (box(34.4, 47, -10, 41.5)) return R.south;
  if (box(22, 31.7, 27, 33.8)) return R.nile;
  if (box(12.5, 40, -18, 63) && !(lat < 18 && lon < 32)) return lat > 35.4 && lon > 19 && lon < 52 || (lat > 32.8 && lon > 34.8 && lon < 36.8) ? R.levant : R.desert;       // (north of Syria roofs are often tiled; from Morocco to Iran they are flat)
  if (box(5, 37, 60, 93)) return R.india;
  if (box(30, 46, 127, 146) || box(24, 30, 127, 132)) return R.japan;
  if (box(20.5, 54, 73, 135)) return R.china;
  if (box(-11, 28, 92, 155)) return R.seasia;
  if (box(9.5, 18, -18, 32)) return R.sahel;
  if (box(-36, 18, -20, 53)) return R.africa;
  if (box(-50, -9, 110, 180)) return R.aus;
  return { ...D, name: 'world', attic: D.cover };
}
// one of a weighted list [[a, b, share], ...]
export function draw(list, r) { let s = 0; for (const q of list) s += q[2]; r *= s; for (const q of list) { r -= q[2]; if (r <= 0) return q; } return list[list.length - 1]; }
