import { visibleGroup } from './tyreProfile.js'
import { machines } from './catalogue.js'

// Preserve the machine indexes used by the original catalogue and film sequence.
// Each row of vehicles.webp follows the corresponding group's order below.
export const vehicleGroups = [
  { id: 'heavy', label: 'Heavy Machinery', short: 'Heavy', items: machines },
  {
    id: 'light',
    label: 'Light Vehicles',
    short: 'Light',
    items: ['Cars', 'SUVs & 4×4s', 'Vans', 'Pickups', 'Mini Trucks'],
  },
  {
    id: 'two',
    label: 'Two Wheelers',
    short: '2 Wheel',
    items: ['Motorcycles', 'Scooters', 'Sport Bikes', 'Dirt Bikes', 'Bicycles'],
  },
  {
    id: 'three',
    label: 'Three Wheelers',
    short: '3 Wheel',
    items: [
      'Tuk Tuks',
      'Cargo Three Wheelers',
      'Electric Rickshaws',
      'Delivery Three Wheelers',
      'Cargo Trikes',
    ],
  },
  {
    id: 'other',
    label: 'Other',
    short: 'Other',
    items: ['Buses', 'Trailers', 'ATVs', 'Ride-on Mowers', 'Wheelbarrows'],
  },
]
export const vehicleTypes = vehicleGroups.flatMap((group) => group.items)
export const enquiryTypes = [
  'Motorcycle or scooter',
  'Car, van or SUV',
  'Bus or road truck',
  'Farm tractor or implement',
  'Heavy machinery',
  'Forklift or industrial',
  ...vehicleTypes.slice(machines.length),
  'Other',
]

// Read only the active branch on click. The public homepage never seeds ERP demo records.
export function branchStoreLink(category, root, branchId) {
  const db = branchId && branchId !== 'HQ' ? root?.branches?.find((b) => b.branchId === branchId) : root
  if (db?.products?.some((p) => p.active && visibleGroup(db, p) && p.category === category)) {
    return '/store/?category=' + encodeURIComponent(category)
  }
  return ''
}
