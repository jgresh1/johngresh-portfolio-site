# Sources and their terms

World Flight stores none of the world. The page asks these services directly as it runs, and shows this credit line
on the title, the globe and in the menu (`CREDITS` in `site/js/net.js`).

| What | Source | Terms | Note |
|---|---|---|---|
| Ground and globe photographs | Esri World Imagery (`server.arcgisonline.com` and `services.arcgisonline.com`, two addresses of the one service; the ground's tiles are shared between them) | Esri Master License Agreement; "Powered by Esri" and the imagery providers shown | On the credit line. The address is one line in `net.js` |
| Ground and globe photographs, if Esri's do not arrive | EOxCloudless (Sentinel-2 cloudless 2016) by EOX IT Services GmbH, from `tiles.maps.eox.at` | CC BY 4.0 (the 2016 edition; later editions are not); "Proper attribution is required for any usage" | Used only for the rest of a visit in which Esri stopped answering while other servers still did (`photoFetch` in `net.js`). Credit line then reads "EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0" |
| Ground heights | Terrain Tiles on AWS Open Data ("terrarium", from Mapzen) | Open; attribution to the underlying sets (SRTM, GMTED, GEBCO, national surveys) | |
| Water, buildings, names | OpenFreeMap vector tiles (OpenMapTiles layout) of OpenStreetMap | OpenStreetMap: ODbL. OpenMapTiles: CC BY 4.0. OpenFreeMap's public server: free, no key, no limit stated | Credit: "OpenFreeMap © OpenMapTiles, data from OpenStreetMap" |
| Roof colours, and where unmapped buildings stand | Worked out in the page from the ground photographs above, as they are shown | As those photographs | Nothing is kept or sent. The made-up buildings (`fill.js`) are guesses, marked as such in the code. The handful of numbers in their rule were fitted once, off the page, against building outlines from the Overture Maps Foundation (ODbL) at 25 places and from the map above at 35 more squares of open country, with four marked by hand; none of that data is in the game |
| Landmarks and bridges | Made in code (`landmarks.js`, `famous.js`, `bridges.js`) from published heights, widths and dates; their places from the map above | Facts; no model, plan or picture was copied | What lies between the published figures is made up to look right from the air |
| Cutting outlines into triangles | `earcut` in `site/js/plan.js`, written after Mapbox's earcut | ISC, © Mapbox | |
| Airports and runways | OurAirports (`ourairports.com`) | Public domain | Cut down by `tools/build_airports.py` into `site/data/airports.json` |
| Live weather | Open-Meteo | Data CC BY 4.0, with a link to open-meteo.com beside it | On the credit line. The game is free and has no advertising |
| Airport weather reports | NOAA Aviation Weather Center | Public domain | Through `serve.py` here, and on the site through the route Tokyo Flight's Worker has at tokyo.johngresh.org |
| The globe's ground and sea, down to 600 m a dot | NASA GIBS, Blue Marble Next Generation | Public domain; NASA asks to be credited | Credited as "NASA EOSDIS GIBS" |
| Clouds on the globe | NASA GIBS, VIIRS (NOAA-20) corrected reflectance | Public domain; NASA asks to be credited | Credited as "NASA EOSDIS GIBS" |
| City lights on the globe | NASA GIBS, VIIRS Black Marble 2016 | Public domain; NASA asks to be credited | Same |
| Place and address search, as it is typed | Photon, komoot's public server (`photon.komoot.io`), of OpenStreetMap | Data: ODbL, "© OpenStreetMap contributors". Server: "You can use the API for your project, but please be fair - extensive usage will be throttled", no promise that it stays up | What is typed in the search box is sent to it (and, when the globe is close in, roughly where it is looking). Read Dec 1 2026 |
| Exact address, on Enter only | Nominatim, the OpenStreetMap Foundation's public server | Data: ODbL. Usage policy: at most one request a second; no search on every key ("Auto-complete search ... you must not implement"); a search "directly triggered by the end-user ... is ok, provided that your number of users is moderate"; the page's address identifies it (the browser's Referer) | So it is asked only when Enter is pressed and the house typed was not found, once per text. If the game ever has many players, this needs its own server or a paid one. Read Dec 1 2026 |
| Place names, when Photon cannot be reached | Open-Meteo geocoding (GeoNames data) | CC BY 4.0 | What is typed is sent to it then |
| three.js | `site/vendor/` | MIT | |

The two aircraft are John Gresh's own models (`Desktop/katy_studio`, `Desktop/ad1_studio`). NASA's insignia are left
off the AD-1. The name "NASA AD-1" and the registration N805NA describe the real aircraft.

## Pulqui II edition

The 3D airframe, Nene cutaway, flight integration, hangar and apron are built in code. The model in `site/assets/pulqui/Pulqui-II.html` and the two flight packs come from the same Pulqui reconstruction. The [FAdeA aircraft catalogue](https://www.fadeasa.com.ar/documentos/30/Libro_versi%C3%B3n_web_COMPRIMIDO.pdf#page=46) and [Pulqui II walkaround photographs](https://warbirdswalkaround.wixsite.com/warbirds/fma-i-a-33-pulqui-ii) informed the reconstruction. Reference photographs are not redistributed.

The [FAdeA catalogue](https://www.fadeasa.com.ar/documentos/30/Libro_versi%C3%B3n_web_COMPRIMIDO.pdf#page=46) lists four 20 mm Hispano Mk V cannons in the nose. The [FMA history](https://cyt-ar.com.ar/cyt-ar/images/e/ef/FMA.pdf#page=111) records the fit on Prototype 04. The positions of the four recessed ports below the intake follow [museum views of Prototype 05](https://acesflyinghighthesurvivors.wordpress.com/2020/02/01/argentinas-pulqui-ii-south-americas-first-swept-wing-jet-fighter/). The model shows static guns at these ports. The precise equipment carried by 05 remains uncertain. The three smaller openings on the intake divider are separate. The internal geometry and battery rack locations are reconstructions.

The separate inspection viewer embeds its own Three.js MIT notice. Its studio light probe is a repack of the CC0 studio environment distributed with Blender, credited to Greg Zaal of [Poly Haven](https://polyhaven.com). The site's poster stills are renders of the hangar. The flight pilot uses the existing game's hand assets and licences.
## AD-1 and Katy inspection

The two viewers use World Flight’s existing aircraft models and new procedural airframes, cockpit mechanisms, jet sections, landing gear and system simulations. The prefiltered light map in `site/assets/inspect` uses the same CC0 studio lighting by Greg Zaal of [Poly Haven](https://polyhaven.com). The historical sources below inform the illustrations. Photographs, manual pages and manufacturer drawings remain with their respective publishers.

- The default departures for these flights draw on [NASA’s AD-1 description](https://www.nasa.gov/image-article/ad-1/) and the [Payen flight history](https://minijets.org/en/150-300/turbomeca-palas/payen-pa-49/). The flight paths and camera choreography are original to this game.
- The AD-1 mechanisms and systems draw on the flight manual reproduced in [NASA’s Thinking Obliquely, appendix](https://www.nasa.gov/wp-content/uploads/2015/04/ThinkingObliquely-ebook.pdf#page=227) and [NASA’s AD-1 flight tests](https://ntrs.nasa.gov/citations/19800024830).
- The twin turbojets draw on [Minijets’ Microturbo TRS 18](https://minijets.org/en/100-150/microturbo-trs-18/) and the [TRS 18-046 description from HAW Hamburg](https://www.fzt.haw-hamburg.de/pers/Scholz/arbeiten/TextDorawa.pdf#page=31).
- Katy’s layout and split rudder draw on the [Musée de l’Air et de l’Espace collection](https://www.museeairespace.fr/aller-plus-haut/collections/payen-pa-49-katy/) and [Minijets’ Payen Pa. 49](https://minijets.org/fr/150-300/turbomeca-palas/payen-pa-49/). Engine references include the [Palas description](https://minijets.org/fr/150-300/turbomeca-palas/) and a [museum section photograph](https://commons.wikimedia.org/wiki/File:Turbomeca_Palas_cutaway_(MAA)-1.JPG).
- The air data model draws on NASA Glenn’s [pitot-static explanation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/pitot-static-tube-speedometer/) and [atmospheric model](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/earth-atmosphere-equation-metric/).


## Northrop YB-49

The flying wing's shapes, surfaces, film, smoke and sound are made in code, from the same parts as the viewer that **Inspect YB-49** opens. No photographs, scans, outside models or recordings are in it. Published drawings, reports and photographs of the time were read for sizes and looks; what is a guess is marked as one in that viewer's own notes. The name and the markings of the time identify the subject. This is an independent simulation, not connected with Northrop Grumman or the U.S. Air Force.

## SR-71A Blackbird

The Blackbird uses original geometry, procedural surface textures, instrument artwork and animations generated from the JavaScript sources in `site/js/sr`. The inspector shares the World Flight environment, materials and synthesized audio. Public photographs, museum objects, the flight manual and research reports informed the reconstruction. No reference photographs, manual scans, external aircraft models or engine audio recordings are included. Aircraft names, the serial number and period markings identify the subject. This is an independent simulation.

The hangar backdrop and its filtered lighting come from the World Flight hangar. The high-altitude sky uses a procedural cloud field and a reflection map derived from the same shader. The studio setting uses the CC0 studio light probe credited above.

The [SR-71A guide](SR-71.md) lists the references by subsystem. The stand-alone inspector embeds the same local Three.js distribution and its MIT license from `site/vendor/LICENSE-three.txt`. Third-party source links in the help panel only open when requested.

