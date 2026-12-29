// Turn public domain Natural Earth land shapes (world-atlas@2/countries-110m.json)
// into horizontal spans. Run node art/atlas.mjs <path-to-countries-110m.json>.
import fs from 'node:fs'
const { arcs, transform, objects } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const absolute = arcs.map((points) => {
  let x = 0,
    y = 0
  return points.map(([u, v]) => [
    (x += u) * transform.scale[0] + transform.translate[0],
    (y += v) * transform.scale[1] + transform.translate[1],
  ])
})
const land = objects.land.geometries.flatMap((p) =>
  p.arcs.map((poly) => poly[0].flatMap((k) => (k < 0 ? absolute[~k].slice().reverse() : absolute[k]))),
)
const latitudes = []
for (let lat = -85; lat < 85; lat += 1) {
  const spans = []
  for (const poly of land) {
    let [u, v] = poly.at(-1)
    const xs = []
    for (const [x, y] of poly) {
      if (y > lat !== v > lat) xs.push(Math.round((x + ((lat - y) * (u - x)) / (v - y)) * 10) / 10)
      u = x
      v = y
    }
    xs.sort((a, b) => a - b)
    if (xs.length % 2 === 0) spans.push(...xs)
  }
  latitudes.push(spans)
}
fs.writeFileSync('src/land.json', JSON.stringify(latitudes))
