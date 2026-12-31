// Vehicle types remain stable for the catalogue, finder and routing. Merchandising groups are branch data.
export const roots = [
  [
    'earth',
    'Earthmoving & construction',
    [
      'Wheel Loaders',
      'Dump Trucks',
      'Wheeled Excavators',
      'Backhoe Loaders',
      'Skid Steers',
      'Motor Graders',
      'Mobile Cranes',
    ],
  ],
  ['industry', 'Industrial & port', ['Forklifts', 'Port Handlers']],
  ['farm', 'Agriculture', ['Farm Tractors', 'Farm Implements']],
  ['truck', 'Truck & bus', ['Road Trucks', 'Buses', 'Trailers', 'Mini Trucks']],
  ['light', 'Car, van & 4×4', ['Cars', 'SUVs & 4×4s', 'Vans', 'Pickups']],
  ['two', 'Two wheelers', ['Motorcycles', 'Sport Bikes', 'Dirt Bikes', 'Scooters', 'Bicycles']],
  [
    'three',
    'Three wheelers',
    ['Tuk Tuks', 'Cargo Three Wheelers', 'Electric Rickshaws', 'Delivery Three Wheelers', 'Cargo Trikes'],
  ],
  ['other', 'Special applications', ['ATVs', 'Ride-on Mowers', 'Wheelbarrows']],
]
export const defaultCategories = () =>
  roots.flatMap(([id, name, types]) => [
    { id, name, parent: '', visible: true },
    ...types.map((name, i) => ({ id: id + '-' + i, name, parent: id, visible: true })),
  ])
const base = defaultCategories()
const byType = new Map(base.filter((x) => x.parent).map((x) => [x.name, x.id]))
export const groupOf = (p) => p.tyreGroup || byType.get(p.category) || 'other'
export const groupsOf = (db) => db?.tyreCategories || base
export function lineage(db, id) {
  const path = [],
    list = groupsOf(db)
  while (id) {
    const row = list.find((x) => x.id === id)
    if (!row || path.includes(row)) return []
    path.unshift(row)
    id = row.parent
  }
  return path
}
export const groupPath = (db, p) =>
  lineage(db, groupOf(p))
    .map((x) => x.name)
    .join(' / ')
export const belongs = (db, p, key) => !key || lineage(db, groupOf(p)).some((x) => x.id === key)
export function visibleGroup(db, p) {
  const path = lineage(db, groupOf(p))
  return path.length > 0 && path.every((x) => x.visible !== false)
}
export const treads = ['Rib', 'Lug', 'Rib-Lug', 'Block', 'Chevron', 'Rock', 'Smooth']
export const seasons = ['Summer', 'All-season', 'All-weather', 'Winter']
export const featureChoices = {
  tread: [...treads, 'Other'],
  season: seasons,
  layout: ['Symmetric', 'Asymmetric', 'Directional', 'Directional asymmetric'],
  terrain: [
    'Highway',
    'City',
    'Mixed terrain',
    'Off-road',
    'Rock & quarry',
    'Field',
    'Industrial floor',
    'Turf',
  ],
  position: ['Steer', 'Drive', 'Trailer', 'Front', 'Rear', 'All positions'],
  tube: ['Tubeless (TL)', 'Tube type (TT)', 'Solid'],
}
export const featureTitles = {
  tread: 'Tread pattern',
  season: 'Season',
  layout: 'Tread layout',
  terrain: 'Surface',
  position: 'Wheel position',
  tube: 'Tube type',
  loadIndex: 'Load index',
  speedSymbol: 'Speed symbol',
  depth: 'Tread depth (mm)',
  features: 'Features',
}
export const patterns = {
  Rib: 'Long grooves run around the tyre.',
  Lug: 'Wide bars run across the tread.',
  'Rib-Lug': 'Centre ribs meet open shoulder lugs.',
  Block: 'Grooves divide the tread into individual blocks.',
  Chevron: 'Angled bars form a repeating V.',
  Rock: 'Broad, closely spaced blocks form a dense tread.',
  Smooth: 'A continuous surface with no tread grooves.',
}
// Visual groups are browsing aids based on the supplied model photos. They are not fitment approvals.
const photoGroups = {
  Rib: 'aeolus-2 aeolus-3 annaite-3 gri-srilanka-4 ndr-vietnam-6 yokohama-bluearth-es-es32 yokohama-bluearth-van-ry55 apollo-amazer-4g-life michelin-agilis-3 firestone-fs400 michelin-x-incity-ev-z neumex-trio-exl-rib tvs-eurogrip-jaya marathon-pneumatic-wheelbarrow carlisle-wheelbarrow',
  'Rib-Lug': 'aeolus-1 annaite-1 annaite-4 ascenso-1 gri-srilanka-3 gri-srilanka-5 neumex-trio-exl-semi-lug',
  Block:
    'aeolus-4 annaite-2 gri-srilanka-14 yokohama-geolandar-cv-g058 maxxis-bravo-at-771 maxxis-razr-at yokohama-geolandar-a-t-g015 maxxis-maxxcross-mx-ih maxxis-maxxcross-mx-si maxxis-minion-dhf kenda-turf-pro-k382 carlisle-turf-saver',
  Chevron:
    'gri-srilanka-1 gri-srilanka-2 gri-srilanka-6 gri-srilanka-7 ndr-vietnam-1 ndr-vietnam-2 ndr-vietnam-3 ndr-vietnam-4 ndr-vietnam-5 ascenso-2',
  Lug: 'aeolus-5 ascenso-3 ascenso-4 ascenso-5 ascenso-6 gri-srilanka-8 gri-srilanka-9 gri-srilanka-10 gri-srilanka-11 gri-srilanka-12 apollo-bhim-lug tvs-eurogrip-badshah',
  Rock: 'aeolus-6 aeolus-7 gri-srilanka-13',
}
const shapes = new Map(
  Object.entries(photoGroups).flatMap(([group, keys]) => keys.split(' ').map((k) => [k, group])),
)
export function defaultsFor(p) {
  const model = p.picture?.split('/').pop().split('.')[0]
  const known = p.id?.startsWith('ref-') || p.id?.startsWith(model + '-')
  return {
    tyreGroup: groupOf(p),
    tread: known ? shapes.get(model) || '' : '',
    season:
      known && model === 'yokohama-bluearth-es-es32'
        ? 'Summer'
        : known && model === 'yokohama-geolandar-cv-g058'
          ? 'All-season'
          : '',
    tube: p.details?.['Tube type'] || '',
    position: p.details?.['Wheel position'] || '',
  }
}
export function prepareTyres(db) {
  db.tyreCategories ??= defaultCategories()
  for (const p of db.products || [])
    if (!p.tyreGroup) Object.assign(p, { ...defaultsFor(p), ...p, tyreGroup: groupOf(p) })
}
export const batchBlocked = (b) => Boolean(b?.recall || b?.qualityHold || b?.binPurpose === 'Quarantine')
