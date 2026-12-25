// net.js — where the world comes from. Four open sources, none needing an account or a key:
//
//   photo      Esri World Imagery (satellite and aerial photographs, the whole Earth; a metre or better over most land),
//              or EOX's Sentinel-2 mosaic if Esri stops answering (photoFetch, below)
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

// If Esri stops answering this site while the rest of the internet still answers (a block, or its servers down), the
// photographs come from EOX's Sentinel-2 mosaic for the rest of the visit: free (the 2016 edition is CC BY 4.0), no key,
// the whole Earth, but 10 m a pixel, so it is soft close to the ground. Its level 14 is the sharpest worth asking for
// (deeper levels are the same picture enlarged); deeper ground stretches it. `?photo=open` starts with it.
const OPEN = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/';
const OPEN_MAX = 14, FAILS = 12;
export const SRC = { photo: Q.get('photo') === 'open' ? 'open' : 'esri', esriFails: 0, probing: false };
export const photoMax = () => (SRC.photo === 'open' ? OPEN_MAX : PHOTO_MAX);
// Esri's "not yet available" card (EOX has none; a plain tile of its own could be that size by chance)
export const isBlank = (size) => SRC.photo === 'esri' && size === PHOTO_BLANK;

const wrap = (x, z) => { const n = 2 ** z; return ((x % n) + n) % n; };
export const photoUrl = (z, x, y) => {
  const c = wrap(x, z);
  if (SRC.photo === 'open') return z > OPEN_MAX ? null : `${OPEN}${z}/${y}/${c}.jpg`;
  return `${PHOTO[(c + y) & 1]}${z}/${y}/${c}`;
};
export const heightUrl = (z, x, y) => `${HEIGHT}${z}/${wrap(x, z)}/${y}.png`;

// Every ground photograph is asked for through here, so Esri's answers can be watched. A level the source does not
// have answers as a 404, which the callers already read as "nothing sharper here".
export async function photoFetch(z, x, y, init) {
  const url = photoUrl(z, x, y), esri = SRC.photo === 'esri';
  if (!url) return new Response(null, { status: 404 });
  try {
    const r = await fetch(url, init);
    if (esri) { if (r.ok || r.status === 404) SRC.esriFails = 0; else esriFailed(); }
    return r;
  } catch (e) { if (esri && e.name !== 'AbortError') esriFailed(); throw e; }
}
// A dozen refusals in a row with no answer between: is it Esri, or this visitor's whole connection? One small tile
// from another server says. Only if that one arrives does the game change source (a dropped connection must not).
function esriFailed() {
  if (++SRC.esriFails < FAILS || SRC.probing || SRC.photo !== 'esri') return;
  SRC.probing = true;
  fetch(heightUrl(0, 0, 0), { mode: 'cors', cache: 'no-store' })
    .then((r) => { if (r.ok && SRC.esriFails >= FAILS && SRC.photo === 'esri') { use('open'); recheck(15); } })
    .catch(() => {})
    .finally(() => { SRC.probing = false; if (SRC.photo === 'esri') SRC.esriFails = 0; });
}
// While the stand-in is in use, one tile is asked of Esri now and then (after 15 s, then twice as long each time it is
// still refused, at most ten minutes): a short outage costs a few seconds of soft ground, a block one request in ten
// minutes. When it answers, Esri's photographs come back and the ground sharpens again as it is seen.
function recheck(s) {
  setTimeout(() => {
    if (SRC.photo !== 'open') return;
    fetch(`${PHOTO[0]}3/3/2`, { mode: 'cors', cache: 'no-store' })
      .then((r) => { if (r.ok) use('esri'); else recheck(Math.min(s * 2, 600)); })
      .catch(() => recheck(Math.min(s * 2, 600)));
  }, s * 1000);
}
function use(src) {
  SRC.photo = src; SRC.esriFails = 0;
  console.warn(src === 'open' ? 'photographs: Esri does not answer this site; the Sentinel-2 mosaic stands in' : 'photographs: Esri answers again');
  window.dispatchEvent(new Event('photosource'));
}

// The vector tiles' address carries the date of the weekly build, so it is read from the service's own
// description once (a small JSON file) and every tile is asked for at the address that gives.
let mapTemplate = null, mapAsked = null;
// (A lost answer is asked for again for about a minute: this one small file decides whether there are houses, seas and
// woods at all. After that it is null, and whoever asks next starts it over.)
export function mapReady() {
  const ask = (n) => fetch(MAPS).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((j) => { mapTemplate = j.tiles[0]; return mapTemplate; })
    .catch((e) => { NET.fails++; if (n < 10) return new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** n, 8000))).then(() => ask(n + 1)); console.warn('map tiles: no address', e.message || e); mapAsked = null; return null; });
  return (mapAsked ??= ask(0));
}
export const mapUrl = (z, x, y) => (mapTemplate ? mapTemplate.replace('{z}', z).replace('{x}', wrap(x, z)).replace('{y}', y) : null);

// kept as a function of its own so every tile goes through one door (counts, and one place to add a cache route)
export function fetchTile(url, init) { return fetch(url, init); }

// The credit line, as the sources ask for it: Esri wants "Powered by Esri" and its imagery providers named, EOX its
// mosaic's own line, Open-Meteo a link beside its data, OpenStreetMap a link to its copyright page (LICENSES.md has the
// terms). It names whichever photographs are in use; creditsText() is the same without the links.
const A = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
const IMAGERY = {
  esri: `${A('https://www.esri.com/', 'Powered by Esri')} · Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community`,
  open: `Imagery: ${A('https://cloudless.eox.at/', 'EOxCloudless')} by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0`,
};
export const creditsHtml = () => `${IMAGERY[SRC.photo]} · Heights: Mapzen / AWS Terrain Tiles (SRTM, GEBCO and national surveys) · Map: ${A('https://openfreemap.org/', 'OpenFreeMap')} © ${A('https://openmaptiles.org/', 'OpenMapTiles')}; search: Photon, Nominatim; data © ${A('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')} · Weather: ${A('https://open-meteo.com/', 'Open-Meteo.com')}, ${A('https://aviationweather.gov/', 'NOAA')} · Airports: ${A('https://ourairports.com/', 'OurAirports')} · The globe from afar, its clouds and city lights: NASA EOSDIS GIBS`;
export const creditsText = () => creditsHtml().replace(/<[^>]+>/g, '');
export const opt = (k, d = null) => (Q.has(k) ? Q.get(k) : d);
