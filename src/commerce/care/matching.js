import { records } from '../suite/core.js'
import { dotDate } from '../suite/stock.js'
import { visibleGroup } from '../../tyreProfile.js'
export const sizeKey = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/\s/g, '')
    .replace(/×/g, 'X')
export function readMarks(text) {
  const raw = String(text).toUpperCase().replace(/×/g, 'X')
  const size = raw.match(
    /\b(?:LT|P|ST)?\s*(?:\d{3}\s*\/\s*\d{2,3}\s*(?:Z?R|-)\s*\d{2}(?:\.5)?|\d{1,4}(?:\.\d{1,2})?\s*(?:R|X|-)\s*\d{1,2}(?:\.5)?(?:\s*[-R]\s*\d{2})?)\b/,
  )?.[0]
  // A standalone four-digit number may be a size, serial or approval number.
  const dot = raw.match(/\bDOT[\s:.-]*[A-Z0-9 .-]{0,20}?\b(\d{4})\b/)?.[1] || ''
  return { size: sizeKey(size), dot }
}
export function validWeek(v, day) {
  try {
    return dotDate(v) <= day
  } catch {
    return false
  }
}
export const canBrowse = (db, p) => p?.active && !p.verify && visibleGroup(db, p)
export function vehicleRows(db) {
  return records(db, 'fitment').filter((x) => {
    const p = db.products.find((p) => p.id === x.sku)
    return x.active && canBrowse(db, p) && p.size === x.size
  })
}
export function narrow(rows, fields) {
  return rows.filter((x) =>
    Object.entries(fields).every(
      ([k, v]) => !v || (k === 'year' ? +v >= x.year && +v <= (x.through || x.year) : x[k] === v),
    ),
  )
}
const applications = {
  Highway: ['Road Trucks', 'Trailers', 'Buses', 'Cars', 'SUVs & 4×4s', 'Pickups', 'Vans', 'Motorcycles'],
  City: ['Cars', 'Scooters', 'Tuk Tuks', 'Vans', 'Mini Trucks', 'Buses', 'Bicycles'],
  Field: ['Farm Tractors', 'Farm Implements'],
  'Industrial floor': ['Forklifts', 'Port Handlers'],
  'Rock & quarry': ['Wheel Loaders', 'Dump Trucks', 'Wheeled Excavators', 'Motor Graders'],
  Turf: ['Ride-on Mowers', 'ATVs'],
  'Off-road': ['Dirt Bikes', 'ATVs', 'Backhoe Loaders', 'Wheel Loaders', 'Dump Trucks'],
  'Mixed terrain': ['Pickups', 'SUVs & 4×4s', 'Backhoe Loaders', 'Skid Steers'],
}
export function roadOptions(products, surface, vehicle = '', size = '') {
  const rows = products.filter(
    (p) =>
      p.active &&
      !p.verify &&
      (!vehicle || vehicle === p.category) &&
      (!size || sizeKey(p.size) === sizeKey(size)),
  )
  const exact = rows.filter((p) => p.terrain === surface)
  const suggestions = rows.filter((p) => !p.terrain && applications[surface]?.includes(p.category))
  return { exact, suggestions }
}
