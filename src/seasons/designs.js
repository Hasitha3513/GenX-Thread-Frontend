// Stable, theme-scoped IDs are stored on calendar events. Keep the first choice
// compatible with artwork shown before the design picker was introduced.
const art = (id, label, name, color, effect) => ({ id, label, name, color, effect })
export const designs = {
  christmas: [
    art('classic', 'Baubles', 'Classic snowfall', '#164268', 'snow'),
    art('tree', 'Tree', 'Twinkling pine', '#04634c', 'flurry'),
    art('sleigh', 'Sleigh', 'Moonlight sleigh', '#373191', 'gust'),
    art('frost', 'Frost', 'Crystal snowfall', '#127cac', 'crystals'),
    art('bells', 'Bells', 'Golden bells', '#92213c', 'goldsnow'),
  ],
  newyear: [
    art('classic', 'Fireworks', 'Golden fireworks', '#983000', 'confetti'),
    art('clock', 'Clock', 'Midnight countdown', '#393587', 'stars'),
    art('balloons', 'Balloons', 'Balloon parade', '#99345f', 'party'),
  ],
  ramadan: [
    art('classic', 'Crescent', 'Crescent and lanterns', '#005d55', 'stars'),
    art('skyline', 'Skyline', 'Moonlit skyline', '#273676', 'comets'),
    art('fanous', 'Lanterns', 'Lantern canopy', '#703986', 'glow'),
  ],
  eid: [
    art('classic', 'Crescent', 'Crescent confetti', '#005d55', 'confetti'),
    art('gifts', 'Gifts', 'Eid gifts', '#762656', 'party'),
    art('mosaic', 'Mosaic', 'Golden star mosaic', '#066b89', 'stars'),
  ],
  deepavali: [
    art('classic', 'Lamps', 'Festival of lights', '#9b193c', 'glow'),
    art('rangoli', 'Rangoli', 'Spinning rangoli', '#731175', 'petals'),
    art('diya', 'Diya', 'Temple lights', '#ab4009', 'embers'),
  ],
  avurudu: [
    art('classic', 'Sun', 'Avurudu sunshine', '#983000', 'glow'),
    art('koha', 'Koha', 'Koha and erabadu', '#8e3123', 'blossoms'),
    art('lamp', 'Oil lamp', 'Brass oil lamp', '#80531b', 'embers'),
  ],
  vesak: [
    art('classic', 'Lanterns', 'Vesak lanterns', '#572674', 'glow'),
    art('lotus', 'Lotus', 'Lotus reflections', '#195e7e', 'petals'),
    art('sky', 'Night sky', 'Floating lanterns', '#312674', 'embers'),
  ],
  rain: [
    art('classic', 'Rain', 'Monsoon rain', '#164268', 'rain'),
    art('rainbow', 'Rainbow', 'Sun shower', '#116c91', 'shower'),
    art('storm', 'Storm', 'Rolling thunder', '#343968', 'storm'),
  ],
}

export function designFor(theme, id) {
  const choices = designs[theme]
  return choices.find((d) => d.id === id) || choices[0]
}
