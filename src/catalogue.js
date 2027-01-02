import { defaultsFor, groupPath } from './tyreProfile.js'
import vehicleTyres from './vehicleTyres.js'
import listings from './listings.js'
// Category assignments help people browse. Fitment must be verified separately.
export const machines = [
  'Wheel Loaders',
  'Dump Trucks',
  'Wheeled Excavators',
  'Backhoe Loaders',
  'Forklifts',
  'Skid Steers',
  'Motor Graders',
  'Mobile Cranes',
  'Farm Tractors',
  'Road Trucks',
  'Port Handlers',
  'Farm Implements',
]
const brandNames = {
  aeolus: 'Aeolus',
  'ndr-vietnam': 'NDR Vietnam',
  'gri-srilanka': 'GRI Sri Lanka',
  annaite: 'Annaite',
  ascenso: 'Ascenso',
}
export const brands = Object.values(brandNames)
export const storeNumber = '94715888111'
export const unknown = 'Ask HMTP'
const prompts = [
  'Include the loader model, bucket capacity and ground surface in your enquiry.',
  'Tell us the loaded axle weight, haul distance and road surface when requesting a quote.',
  'Include your excavator model and whether the wheels have a single or twin tyre setup.',
  'Let us know whether you need front or rear tyres and include the marking from the existing sidewall.',
  'Include the forklift model, lifting capacity and the tyre size on the axle you are replacing.',
  'Let us know the skid steer model and whether it works on concrete, gravel or soil.',
  'Include the grader model and the type of surface you maintain.',
  'Include your crane model, axle loads and road speed when asking about fitment.',
  'Send the tractor model and both front and rear tyre markings so we can check the pairing.',
  'Include the axle position, load rating and the full size marking from your truck.',
  'Share the machine model, working load and rim details when requesting a price.',
  'Include the implement type, wheel size and loaded weight in your enquiry.',
]
export const inventory = listings.flatMap(([key, name, machine, link, rows]) => {
  const brand = brandNames[key.replace(/-\d+$/, '')]
  return (rows.length ? rows : [['', '']]).map(([size, ply, pattern]) => {
    const code = (pattern || name).match(/(?:^| )([LRGE])-?(\d)(?:$|\/)/)
    const questionable = key === 'ascenso-4'
    const rating = ply ? ply + ' PR' : unknown
    const tube = (pattern || name).match(/\b(TL|TT)\b/)
    return {
      id:
        key +
        '-' +
        (size.replace(/[^A-Za-z0-9]+/g, '-') || 'enquiry') +
        (ply ? '-' + ply.replace('/', '-') : ''),
      brand,
      name,
      category: machines[machine],
      picture: '/products/' + key + '.jpg',
      source: 'https://hmtp.lk/' + link,
      description: questionable
        ? 'The HMTP listing shows 12.16X5. Please confirm this unusual size marking with the team before ordering.'
        : !size
          ? 'HMTP lists this pattern without sizes. Send the full marking on your current tyre to check options.'
          : prompts[machine],
      size: size || unknown,
      rating,
      option: rows.filter(([s]) => s === size).length > 1 ? size + ' · ' + rating : size || unknown,
      construction: !size || questionable ? unknown : size.includes('R') ? 'Radial' : 'Bias',
      code: code ? code[1] + '-' + code[2] : name.includes('IND') ? 'IND-4' : '',
      rim: !size || questionable ? '' : size.split(/[XR]/).at(-1).replace(')', ''),
      details: {
        ...(pattern ? { 'Listed pattern': pattern } : {}),
        ...(tube ? { 'Tube type': tube[1] === 'TL' ? 'Tubeless (TL)' : 'Tube type (TT)' } : {}),
      },
    }
  })
})
// Keep catalogue-only references out of ERP seed stock, prices and financial reports.
export const references = vehicleTyres.flatMap((pattern) =>
  pattern.sizes.map((entry) => {
    const { size, position, etrto, ply = pattern.ply } = typeof entry === 'string' ? { size: entry } : entry
    const rating = ply ? ply + ' PR' : unknown
    // Bicycle wheel names are not rim diameters. Preserve their exact ETRTO markings.
    const rim = etrto ? '' : size.match(/[RD-](\d+(?:\.\d+)?)C?$/)?.[1] || ''
    return {
      id: 'ref-' + pattern.key + '-' + size.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: pattern.name,
      category: pattern.category,
      brand: pattern.brand,
      source: pattern.source,
      picture: '/products/reference/' + pattern.key + '.webp',
      description: pattern.description,
      reference: true,
      size,
      rating,
      option: position ? size + ' · ' + position : size,
      rim,
      code: '',
      construction: pattern.construction || unknown,
      details: {
        ...(position ? { 'Wheel position': position } : {}),
        ...(etrto ? { ETRTO: etrto } : {}),
        ...(pattern.tube ? { 'Tube type': pattern.tube } : {}),
      },
    }
  }),
)
export const catalogue = [...inventory, ...references]
for (const p of catalogue) Object.assign(p, defaultsFor(p), { groupLabel: groupPath(null, p) })
export const catalogueBrands = [...new Set(catalogue.map((t) => t.brand))].sort((a, b) => a.localeCompare(b))
export const byVehicle = (filters, category, list = catalogue) => {
  const next = { ...filters, category }
  if (!category) return next
  for (const key of ['size', 'brand', 'code', 'construction', 'q', 'groupLabel', 'tread', 'season']) {
    if (next[key] && !filterMatches({ category, [key]: next[key] }, list).length) delete next[key]
  }
  return filterMatches(next, list).length ? next : { category }
}
export function finderOptions(filters, list = catalogue) {
  const available = (key) => filterMatches({ ...filters, [key]: '' }, list)
  const offered = new Set(available('brand').map((p) => p.brand))
  return {
    sizes: sizes(available('size')),
    brands: catalogueBrands.filter((brand) => offered.has(brand)),
  }
}
export const itemLabel = (p) => p.brand + ' ' + p.name + ' · ' + p.option
export const product = (id) => catalogue.find((t) => t.id === id)
export const samePattern = (p, t) => p.brand === t.brand && p.name === t.name
export const variantList = (p, list = catalogue) => list.filter((t) => samePattern(p, t))
export const sizes = (list) =>
  [...new Set(list.map((p) => p.size).filter((size) => size !== unknown))].sort(
    (a, b) =>
      parseFloat(a.replace(/^[A-Z]+/, '')) - parseFloat(b.replace(/^[A-Z]+/, '')) || a.localeCompare(b),
  )
export const codes = [...new Set(inventory.flatMap((t) => t.code.split(' / ')).filter(Boolean))].sort()
export const clean = (str) => str.toLowerCase().replace(/[^a-z0-9]/g, '')
export function filterMatches(filters, list = catalogue) {
  return list.filter((p) =>
    Object.entries(filters).every(([k, v]) => {
      if (!v) return true
      if (k === 'code') return (p.code || '').split(' / ').includes(v)
      if (k === 'q') {
        const words = [
          p.id,
          p.brand,
          p.name,
          p.size,
          p.size.replace('X', '-'),
          p.code,
          p.rating,
          p.category,
          p.tread,
          p.terrain,
          p.season,
          p.features,
          p.groupLabel,
          p.layout,
          p.position,
          p.tube,
          p.construction,
          ...Object.values(p.details || {}),
        ].join(' ')
        if (!clean(v)) return false
        const hay = clean(words)
        return (
          hay.includes(clean(v)) ||
          v
            .trim()
            .split(/\s+/)
            .every((part) => hay.includes(clean(part)))
        )
      }
      return p[k] === v
    }),
  )
}
export function groupPatterns(list) {
  const rows = []
  const brands = new Map()
  for (const p of list) {
    if (!brands.has(p.brand)) brands.set(p.brand, new Map())
    const patterns = brands.get(p.brand)
    if (!patterns.has(p.name)) {
      const variants = []
      patterns.set(p.name, variants)
      rows.push(variants)
    }
    patterns.get(p.name).push(p)
  }
  return rows
}
export function specifications(p) {
  return {
    'Vehicle type': p.category,
    'Tyre size': p.size,
    ...(p.tread ? { 'Tread pattern': p.tread } : {}),
    ...(p.season ? { Season: p.season } : {}),
    Construction: p.construction,
    ...(!p.details.ETRTO ? { 'Rim diameter': p.rim ? p.rim + ' in' : unknown } : {}),
    ...(p.code ? { 'Tread code': p.code } : {}),
    'Ply rating': p.rating,
    ...p.details,
  }
}
export function quoteText(items, notes = '') {
  return [
    'Hello Heavy Machinery Tyre Point,',
    'Please confirm availability, lead time and your price in LKR for:',
    ...items.map(({ id, qty }) => {
      const p = product(id)
      return (
        qty +
        ' × ' +
        p.brand +
        ' ' +
        (p.details['Listed pattern'] || p.name) +
        ' · ' +
        (p.size === unknown ? 'please confirm size' : p.size) +
        (p.details['Wheel position'] ? ' · ' + p.details['Wheel position'] : '') +
        (p.rating === unknown ? '' : ' · ' + p.rating) +
        ' (' +
        p.category +
        ')'
      )
    }),
    notes.trim(),
    'Thank you.',
  ]
    .filter(Boolean)
    .join('\n')
}
