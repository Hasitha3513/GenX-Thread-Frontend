# Heavy Machinery Tyre Point

This React and Vite site presents the Colombo shop's catalogue with a guided finder, product links, size comparisons and a local quote draft. Use Node.js 22.12 or later. Run `npm ci`, `npm run dev`, `npm test`, `npm run build` and `npm run preview` for setup, development, tests, static output and preview respectively.

## Catalogue and contact data

The 37 entries in `src/listings.js` use the five product directories on https://hmtp.lk/ and their linked detail pages. Rows contain the product image key, model name, index into the machine list, source page and the size records. Preserve the model key, size and ply to keep links stable. The HMTP product photos and marks are under `public/products` and `public/brands`. The shop logo is the supplied WebP. Business details come from HMTP's home and about pages.

The catalogue contains 125 distinct model, size and rating combinations plus one enquiry-only model. Repeated identical records were collapsed. The Annaite 302 entry uses its matching title link. The GRI Grip EX R410 listing has no linked specifications. Ascenso SSB330 shows an unusual size on HMTP's detail page, so the site asks for confirmation. Ask the supplier to verify product marks, matching rim, ply and fitment. Machine groupings are browsing aids. Construction and rim fields are interpreted from the listed markings.

There is no live inventory, price feed, checkout or automatic messaging. HMTP's WhatsApp number is in `src/catalogue.js`. The buyer chooses to open WhatsApp and confirms sending there. Product selections and comparisons are stored locally in the visitor's browser. Extra notes live only in the open draft.

## Motion

The hero and quarry use a shared clock with pause, slide selection, visibility detection and reduced motion support. The interactive example wheel uses 90 angle views and 24 disassembly frames from the custom Blender model in `art/wheel.py`. The turntable is educational and does not depict a particular product listing. To rebuild its WebP sequence, run `blender -b -t 7 -P art/wheel.py -- 0 114` from this directory with Blender 4.3.

The homepage and Watch film player both repeat one mixed playlist. It opens with a large rotating construction tyre, then alternates between road and field vehicles and worksite machinery. The last sports car wheel leads back to the opening close-up. The thumbnail strip follows the same order. The ten silent edits use stock footage licensed through [Pexels](https://www.pexels.com/license/). They illustrate applications. No ownership of the vehicles, use of any specific listed tyre or endorsement by the drivers is implied. The separate quarry and globe chapters remain illustrated.

The desktop and smaller encodes live in `public/films` and `public/films/small` respectively. The hero and Watch film player use the shared sequence in `src/filmLibrary.js`. The numbers below are asset IDs. Asset 0 leads the rotation. Truck and tractor links use the matching catalogue filters. Unlisted vehicle types open an enquiry with the category selected. The progress indicator follows the actual MP4 duration. Each film uses a WebP still when autoplay is blocked or reduced motion is requested. Small copies in `public/films/thumbs` keep the ten navigation images lightweight. Watch film opens the player with native media controls.

| Film | Source and creator | In point (s) | Cut length (s) |
| --- | --- | ---: | ---: |
| 5 · Road trucks | [Passing semi-trailer, EJ Merl](https://www.pexels.com/video/a-semi-truck-is-driving-down-the-road-17899033/) | 1.82 | 4.65 |
| 5 · Road trucks | [Rolling truck tyres, Chris Flaten](https://www.pexels.com/video/a-close-up-shot-of-truck-tires-4157778/) | 2.40 | 3.90 |
| 6 · Motorcycles | [Sport bike on the highway, Hasan basri Yentekün](https://www.pexels.com/video/motorcyclist-riding-sport-bike-on-open-highway-33109039/) | 0.05 | 7.65 |
| 7 · 4×4s | [Climbing a sandy trail, Connor Scott McManus](https://www.pexels.com/video/car-driving-off-road-11794063/) | 2.35 | 4.10 |
| 7 · 4×4s | [Wheels in soft ground, Connor Scott McManus](https://www.pexels.com/video/car-driving-through-mud-11794068/) | 1.11 | 4.38 |
| 8 · Sports cars | [Steering through a turn, Leo Luna](https://www.pexels.com/video/white-subaru-sports-car-10410753/) | 0.10 | 6.28 |
| 9 · Tractors | [Tractor turning the soil, TUN Photo THAILAND](https://www.pexels.com/video/a-farmer-plowing-the-ground-with-a-tractor-7940607/) | 6.25 | 4.67 |
| 9 · Tractors | [Rear tractor tyre at work, TUN Photo THAILAND](https://www.pexels.com/video/using-massey-ferguson-in-a-agricultural-land-7940545/) | 0.18 | 3.75 |
| 0 · Heavy Duty | [Wheels rolling on a construction site, ad urpina](https://www.pexels.com/video/a-big-wheels-rolling-5759273/) | 0.16 | 3.64 |
| 0 · Heavy Duty | [Tractor in a field, Joey D.](https://www.pexels.com/video/tractor-with-cultivating-machine-on-field-13456748/) | 1.00 | 3.90 |
| 1 · Wheel loaders | [Loader carrying material, TUN Photo THAILAND](https://www.pexels.com/video/a-backhoe-loader-carrying-loads-7172727/) | 6.80 | 8.50 |
| 2 · Haul trucks | [Loaded dump truck, Tamoor Ahmed](https://www.pexels.com/video/truck-fotage-20712739/) | 1.92 | 7.70 |
| 3 · Forklifts | [Transporting a tyre, Tamoor Ahmed](https://www.pexels.com/video/tyre-transporting-20713591/) | 0.72 | 8.45 |
| 4 · Backhoes | [Backhoe loader at work, Ceylon Traveller](https://www.pexels.com/video/a-backhoe-loader-at-work-on-a-beach-8242950/) | 7.42 | 9.50 |

Scroll to `#world` or select a chapter to explore different vehicles. The globe accepts horizontal drags and keyboard input. The route animation is illustrative. The map uses public domain Natural Earth geography from [world-atlas](https://github.com/topojson/world-atlas). To rebuild `src/land.json` from the version 2 dataset, run `node art/atlas.mjs path/to/countries-110m.json`. In the wheel guide, scroll to disassemble the wheel or choose Exploded view, then use the four markers to read about each part.

Request a tyre creates a separate, editable enquiry for sizes and vehicle types beyond the catalogue. Search passes the unmatched query to the enquiry form. The buyer can copy the draft or open WhatsApp and send it themselves. Availability and price require confirmation from the shop.

## A world of tyres

The globe, interactive 3D wheel guide and five tyre changes share a single pinned section and navigation bar. The `#world` link opens the draggable globe. The original HMTP logo stays centred as the map rotates and fades away when the wheel begins to form. Scroll to fold it into the loader wheel, turn the assembly and separate its parts, or use `#guide` to jump to the interactive model. The 3D control returns to the model. Choosing Bike or continuing past the guide reassembles the wheel and opens the motorcycle scene directly. The `#fit` link starts at the motorcycle. The remaining vehicles are the car, tractor, prime mover and mining truck. Choose World to start over. Each vehicle has a preselected enquiry option, and the three heavy vehicles also link to their HMTP catalogue categories.

Each scene combines a generated studio illustration with a separately modelled Blender wheel. The illustrations are examples and do not establish stock availability or compatibility. The tyre and rim design changes for each vehicle. The camera, axle and ground coordinates are defined in `src/fitSequence.js`. The scroll and replay controls share that timeline in `src/useWorldMotion.js`. To regenerate the five wheel sequences using Blender 4.3 and FFmpeg, run `bash art/render-fit.sh` from the project root. For each folder in `public/fit`, the two endpoints are high-resolution WebP files. The other 31 views are packed into a single 6 × 6 WebP sheet. The large sheets load only near this section, with the adjacent vehicles prepared during playback.

### Arrival, fitting and departure

In `src/worldJourney.js`, the shared timeline coordinates the guide, globe, fitting and drive. The opening map folds into the loader tyre. The projected surface in `src/worldMorph.js` and the gold highlights in `src/tyreSurface.js` share its dimensions. Each vehicle drives in and brakes before the replacement tyre rolls in, turns and seats on the axle. The vehicle drives off, revealing a tyre close-up that stays in place until the next scroll interval. The next vehicle arrives directly. The globe only appears at the start of the section. The mining truck ends the range at the tyre finder. The road truck uses `public/fit/highway.webp` and the other four scenes use `public/range.webp`. Vehicle buttons and Replay run the complete sequence. Backward scrolling lets the visitor revisit a chapter. The reduced motion setting shows a stationary fitted vehicle.

The shared studio stays still behind the five moving silhouettes. In `src/fitRigs.js` each silhouette has a direction, axle centres, radii, light and departure time. The renderer in `src/fitRenderer.js` rolls each wheel by the distance travelled divided by its radius. The 24 views in each 6 × 4 `drive.webp` sheet maintain consistent lighting through one revolution. Run `bash art/render-fit.sh drive` to rebuild only these sheets.

## Search and sharing

The production build renders the homepage, the complete catalogue at `/tyres/` and one HTML page per model. Each model has a single canonical URL. A shared link with a `?variant=` parameter selects a specific size and ply. Previous `#tyre/` links still open quick view. The build generates `sitemap.xml`, `robots.txt` and a 404 page, then checks internal links, images, metadata and catalogue coverage in `scripts/check-pages.mjs`. Update the expected page count in that test when adding or removing models.

If the public domain changes, update `origin` in `scripts/metadata.mjs` before rebuilding. Inspect the result using `npm run preview`. The site does not add visitor tracking.
