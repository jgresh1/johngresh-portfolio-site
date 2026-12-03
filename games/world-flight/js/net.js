// net.js — where the world comes from. Four open sources, none needing an account or a key:
//
//   photo      Esri World Imagery (satellite and aerial photographs, the whole Earth; a metre or better over most land)
//   height     the Terrain Tiles on AWS Open Data ("terrarium": SRTM and national surveys on land, GEBCO under the sea)
//   map        OpenFreeMap's vector tiles of OpenStreetMap: water, buildings, woods, runways, place names
//   weather    Open-Meteo and NOAA's airport reports (weather.js)
//
// Every tile is asked for straight from its source; they are all built to be read by pages on other sites.
// One place to change if a source moves: this file.
const Q = new URLSearchParams(location.search);
export const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
export const HOME = local ? location.origin : new URL('..', import.meta.url).href.replace(/\/$/, '');      // where this page's own files and weather route are

// The live weather is asked for through a small route that keeps one answer for every visitor for a few minutes and
// can read the airports' own reports (a page cannot, directly): serve.py on this PC; on the published site the route
// Tokyo Flight's Worker already has (it takes any place on Earth, and allows johngresh.org). If it does not answer,
// weather.js asks Open-Meteo itself and does without the airports.
export const WX = local ? location.origin : 'https://tokyo.johngresh.org';

export const NET = { photo: 0, height: 0, map: 0, fails: 0, bytes: 0 };
// Esri answers with this exact little picture ("Map data not yet available") where it has nothing sharper
export const PHOTO_BLANK = 2521;
export const PHOTO_MAX = 20;            // the sharpest level asked for (12 cm a pixel at 40 degrees north); where the source stops sooner it says so, tile by tile

// The photo service answers over HTTP/1.1, where a browser keeps six downloads going per address and no more: about
// 40 tiles a second however many are asked for (measured). It has two addresses for the same tiles, so they are
// shared between the two: twice the tiles a second. Which address a tile comes from never changes (its row and
// column decide), so the browser's own store of them still works.
const PHOTO = ['https://server.arcgisonline.com', 'https://services.arcgisonline.com'].map((h) => h + '/ArcGIS/rest/services/World_Imagery/MapServer/tile/');
const HEIGHT = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const MAPS = 'https://tiles.openfreemap.org/planet';

const wrap = (x, z) => { const n = 2 ** z; return ((x % n) + n) % n; };
export const photoUrl = (z, x, y) => { const c = wrap(x, z); return `${PHOTO[(c + y) & 1]}${z}/${y}/${c}`; };
export const heightUrl = (z, x, y) => `${HEIGHT}${z}/${wrap(x, z)}/${y}.png`;

// The vector tiles' address carries the date of the weekly build, so it is read from the service's own
// description once (a small JSON file) and every tile is asked for at the address that gives.
let mapTemplate = null, mapAsked = null;
export function mapReady() {
  return (mapAsked ??= fetch(MAPS).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((j) => { mapTemplate = j.tiles[0]; return mapTemplate; })
    .catch((e) => { console.warn('map tiles: no address', e.message || e); mapAsked = null; NET.fails++; return null; }));
}
export const mapUrl = (z, x, y) => (mapTemplate ? mapTemplate.replace('{z}', z).replace('{x}', wrap(x, z)).replace('{y}', y) : null);

// kept as a function of its own so every tile goes through one door (counts, and one place to add a cache route)
export function fetchTile(url, init) { return fetch(url, init); }

// The credit line, as the sources ask for it: Esri wants "Powered by Esri" and its imagery providers named, Open-Meteo a
// link beside its data, OpenStreetMap a link to its copyright page (LICENSES.md has the terms). CREDITS is the plain text.
const A = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
export const CREDITS_HTML = `${A('https://www.esri.com/', 'Powered by Esri')} · Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community · Heights: Mapzen / AWS Terrain Tiles (SRTM, GEBCO and national surveys) · Map: ${A('https://openfreemap.org/', 'OpenFreeMap')} © ${A('https://openmaptiles.org/', 'OpenMapTiles')}; search: Photon, Nominatim; data © ${A('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')} · Weather: ${A('https://open-meteo.com/', 'Open-Meteo.com')}, ${A('https://aviationweather.gov/', 'NOAA')} · Airports: ${A('https://ourairports.com/', 'OurAirports')} · Clouds and city lights on the globe: NASA EOSDIS GIBS`;
export const CREDITS = CREDITS_HTML.replace(/<[^>]+>/g, '');
export const opt = (k, d = null) => (Q.has(k) ? Q.get(k) : d);
