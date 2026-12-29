export function enquiryText({ type = '', mark = '', qty = 1, notes = '' }) {
  return [
    'Hello Heavy Machinery Tyre Point,',
    'Can you check availability and the price in LKR for this tyre?',
    type && 'Vehicle: ' + type,
    mark.trim() && 'Size or model: ' + mark.trim(),
    'Quantity: ' + (qty || 1),
    notes.trim(),
  ]
    .filter(Boolean)
    .join('\n')
}
