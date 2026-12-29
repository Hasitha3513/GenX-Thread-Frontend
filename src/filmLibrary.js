// A film's asset number is stable even when the order of the collections changes.
export const collections = [
  {
    name: 'Road & field',
    films: [
      {
        id: 5,
        name: 'Road trucks',
        tag: 'Commercial truck tyres',
        title: ['Built for', 'long hauls.'],
        text: 'Heavy Machinery Tyre Point has supplied Sri Lankan fleets and farms since 1998.',
        cta: 'Truck tyres',
        machine: 9,
      },
      {
        id: 6,
        name: 'Motorcycles',
        tag: 'Motorcycle tyres',
        title: ['Two wheels.', 'One road.'],
        text: 'Need a front or rear tyre? Tell us your bike model and the size marked on the sidewall.',
        cta: 'Ask about tyres',
        type: 'Motorcycle or scooter',
      },
      {
        id: 7,
        name: '4×4s',
        tag: '4×4 & SUV tyres',
        title: ['Beyond', 'the road.'],
        text: 'Sand, mud or tarmac? Send your 4×4 model, tyre size and the terrain you drive on most.',
        cta: 'Ask about tyres',
        type: 'Car, van or SUV',
      },
      {
        id: 8,
        name: 'Sports cars',
        tag: 'Passenger car tyres',
        title: ['Take the', 'corner.'],
        text: 'Looking for a particular tyre size? Send the markings from your car’s front and rear tyres.',
        cta: 'Ask about tyres',
        type: 'Car, van or SUV',
      },
      {
        id: 9,
        name: 'Tractors',
        tag: 'Agricultural tyres',
        title: ['Into the', 'fields.'],
        text: 'Compare front and rear tractor tyre sizes, tread patterns and ply ratings for your farm.',
        cta: 'Tractor tyres',
        machine: 8,
      },
    ],
  },
  {
    name: 'Worksite',
    films: [
      {
        id: 0,
        name: 'Heavy Duty',
        tag: 'OTR & industrial tyres in Sri Lanka',
        title: ['Built for', 'Heavy Duty.'],
        text: 'Find tyres by size, brand or machine. Heavy Machinery Tyre Point has served Sri Lanka since 1998.',
        cta: 'Browse tyres',
      },
      {
        id: 1,
        name: 'Wheel loaders',
        tag: 'Wheel loader tyres',
        title: ['Dig in.', 'Lift more.'],
        text: 'Browse loader tyres by size and tread pattern for your next quarry or construction job.',
        cta: 'Loader tyres',
        machine: 0,
      },
      {
        id: 2,
        name: 'Haul trucks',
        tag: 'Earthmover tyres',
        title: ['Made to', 'Move rock.'],
        text: 'Check earthmover tread codes and request a price for your haul truck fleet.',
        cta: 'Dump truck tyres',
        machine: 1,
      },
      {
        id: 3,
        name: 'Forklifts',
        tag: 'Material handling tyres',
        title: ['Keep loads', 'Moving.'],
        text: 'Compare forklift tyre sizes and ply ratings for your yard or warehouse.',
        cta: 'Forklift tyres',
        machine: 4,
      },
      {
        id: 4,
        name: 'Backhoes',
        tag: 'Backhoe loader tyres',
        title: ['Get down', 'To work.'],
        text: 'Check front and rear tyre sizes for your backhoe loader with our team in Colombo.',
        cta: 'Backhoe tyres',
        machine: 3,
      },
    ],
  },
]
// Alternate worksite and road/field films. The car wheel cuts back to the large tyre on repeat.
const byId = new Map(collections.flatMap((group) => group.films.map((film) => [film.id, film])))
export const films = [0, 6, 1, 7, 2, 9, 3, 5, 4, 8].map((id) => byId.get(id))
export const nextIndex = (index, count) => (index + 1) % count
export const thumbnailPath = (id) => '/films/thumbs/work-' + id + '.webp'
export const moviePath = (id, small) => '/films/' + (small ? 'small/' : '') + 'work-' + id + '.mp4'
export const posterPath = (id) => '/films/work-' + id + '.webp'
