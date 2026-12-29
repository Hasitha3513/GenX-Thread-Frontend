import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { collections, films, moviePath, nextIndex, posterPath, thumbnailPath } from '../src/filmLibrary.js'
import { machines, inventory } from '../src/catalogue.js'
import { enquiryText } from '../src/enquiry.js'

test('each hero has fast-start MP4 encodes for desktop and mobile', () => {
  for (const small of [false, true]) {
    for (const { id } of films) {
      const path = 'public' + moviePath(id, small)
      const video = readFileSync(path)
      assert.equal(video.toString('ascii', 4, 8), 'ftyp', path)
      assert.ok(existsSync('public' + posterPath(id)))
      assert.equal(video.indexOf('soun'), -1, path + ' has no audio track')
      const moov = video.indexOf('moov')
      assert.ok(moov > 0 && moov < video.indexOf('mdat'), path)
    }
  }
})
test('the range includes the scene artwork and map coverage around Colombo', () => {
  assert.ok(existsSync('public/range.webp'))
  const spans = JSON.parse(readFileSync('src/land.json', 'utf8'))
  assert.equal(spans.length, 170)
  assert.ok(spans.every((row) => row.length % 2 === 0))
  assert.ok(spans[85 + 7].some((west, i, row) => i % 2 === 0 && west <= 79.87 && row[i + 1] >= 79.87))
})
test('an unlisted size, vehicle, quantity and notes reach the enquiry draft', () => {
  const draft = enquiryText({
    type: 'Car, van or SUV',
    mark: ' 225/45R18 ',
    qty: 4,
    notes: ' Delivery to Colombo ',
  })
  assert.match(draft, /check availability/)
  assert.ok(
    draft.endsWith('Vehicle: Car, van or SUV\nSize or model: 225/45R18\nQuantity: 4\nDelivery to Colombo'),
  )
})
test('an enquiry without a tyre size can use the vehicle details only', () => {
  const draft = enquiryText({ notes: 'Forklift front tyre', mark: '  ' })
  assert.doesNotMatch(draft, /Size or model|Vehicle:|undefined/)
  assert.ok(draft.endsWith('Quantity: 1\nForklift front tyre'))
})

test('each collection has five distinct films and the opening poster is preloaded', () => {
  assert.deepEqual(
    collections.map((c) => c.films.length),
    [5, 5],
  )
  assert.equal(new Set(films.map((f) => f.id)).size, 10)
  assert.ok(readFileSync('index.html', 'utf8').includes(posterPath(films[0].id)))
  for (const film of films) {
    if (film.machine != null) assert.ok(inventory.some((t) => t.category === machines[film.machine]))
  }
})
test('road and field links point to listed products or the right enquiry type', () => {
  const [truck, bike, suv, car, tractor] = collections[0].films
  assert.equal(machines[truck.machine], 'Road Trucks')
  assert.equal(machines[tractor.machine], 'Farm Tractors')
  assert.equal(bike.type, 'Motorcycle or scooter')
  assert.equal(suv.type, 'Car, van or SUV')
  assert.equal(car.type, suv.type)
})

test('the mixed reel starts on the heavy tyre, plays each film once and wraps to that close-up', () => {
  const worksite = collections.find((group) => group.name === 'Worksite')
  let position = 0
  const order = []
  assert.equal(films[0].id, 0)
  assert.equal(films[0].name, 'Heavy Duty')
  for (let i = 0; i < 10; i++) {
    const film = films[position]
    order.push(film.id)
    assert.equal(worksite.films.includes(film), i % 2 === 0)
    assert.ok(existsSync('public' + thumbnailPath(film.id)))
    position = nextIndex(position, films.length)
  }
  assert.deepEqual(
    order.sort((a, b) => a - b),
    collections.flatMap((group) => group.films.map((f) => f.id)).sort((a, b) => a - b),
  )
  assert.equal(position, 0)
})
