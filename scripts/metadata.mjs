import { vehicleTypes } from '../src/vehicleGroups.js'
import {
  vehiclePages,
  directory,
  models,
  modelName,
  modelPath,
  modelForPath,
  variantPath,
  imageText,
} from '../src/routes.js'
import { catalogueBrands, variantList, sizes, storeNumber, unknown } from '../src/catalogue.js'

export const origin = 'https://heavy-machinery-tyre.black-grass-2345.chatgpt.site'
const shop = 'Heavy Machinery Tyre Point'
const logo = origin + '/hmtp.webp'
const store = {
  '@type': 'AutoPartsStore',
  '@id': origin + '/#shop',
  name: shop,
  alternateName: 'HMTP',
  url: origin + '/',
  logo,
  image: origin + '/films/work-0.webp',
  telephone: '+' + storeNumber,
  email: 'hmtp15@gmail.com',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '445, Furgason Road, Mattakkuliya',
    addressLocality: 'Colombo 15',
    addressCountry: 'LK',
  },
  areaServed: { '@type': 'Country', name: 'Sri Lanka' },
  sameAs: ['https://hmtp.lk/'],
}
function crumb(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: origin + path,
    })),
  }
}
function info(p) {
  const list = variantList(p)
  const name = modelName(p)
  const markings = sizes(list)
  if (!markings.length)
    return (
      name +
      ' for ' +
      p.category.toLowerCase() +
      '. Send the sidewall marking to HMTP in Colombo to confirm size, availability and price.'
    )
  if (!p.reference && p.construction === unknown)
    return (
      name +
      ' for ' +
      p.category.toLowerCase() +
      '. Check the listed marking with HMTP in Colombo before ordering. Ask for a price in LKR.'
    )
  const examples = markings.slice(0, 3).join(', ') + (markings.length > 3 ? ' and more' : '')
  return (
    name +
    ' for ' +
    p.category.toLowerCase() +
    '. ' +
    (markings.length === 1 ? 'Size ' : 'Sizes ') +
    examples +
    '. Check specifications and request a quote from HMTP in Colombo.'
  )
}
function productData(p) {
  const group = variantList(p)
  const base = {
    name: modelName(p),
    image: origin + p.picture,
    description: info(p),
    url: origin + modelPath(p),
    brand: { '@type': 'Brand', name: p.brand },
    category: p.category,
  }
  const attributes = (t) => ({
    ...(t.size !== unknown && (t.reference || t.construction !== unknown) ? { size: t.size } : {}),
    additionalProperty: Object.entries({
      'Ply rating': t.rating,
      Construction: t.construction,
      'Tread code': t.code,
      ...t.details,
    })
      .filter(([, v]) => v && v !== unknown)
      .map(([name, value]) => ({ '@type': 'PropertyValue', name, value })),
  })
  if (group.length === 1) return { '@type': 'Product', ...base, ...attributes(p) }
  return {
    '@type': 'ProductGroup',
    ...base,
    productGroupID: modelPath(p).split('/')[2],
    variesBy: ['https://schema.org/size', ...(group.length > sizes(group).length ? ['Ply rating'] : [])],
    hasVariant: group.map((t) => ({
      '@type': 'Product',
      name: base.name + ' ' + t.option,
      url: origin + variantPath(t),
      image: base.image,
      ...attributes(t),
    })),
  }
}
export function metadata(path) {
  const url = origin + path
  const p = modelForPath(path)
  const crumbs = [
    ['Home', '/'],
    ['Tyre catalogue', directory],
  ]
  const vehicle = vehiclePages.find((v) => v.path === path)
  if (vehicle) {
    const { category, variants } = vehicle
    return {
      url,
      title: category + ' tyre sizes | HMTP Sri Lanka',
      description:
        'Compare ' +
        variants.length +
        ' tyre options for ' +
        category.toLowerCase() +
        ' by size, brand and pattern. Ask Heavy Machinery Tyre Point in Colombo for a quote.',
      image: origin + variants[0].picture,
      alt: imageText(variants[0]),
      type: 'website',
      graph: [
        {
          '@type': 'ItemList',
          name: category,
          itemListElement: variants.map((v, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: origin + variantPath(v),
          })),
        },
        crumb([...crumbs, [category, path]]),
      ],
    }
  }
  if (p)
    return {
      url,
      title: modelName(p) + ' Tyres | HMTP Sri Lanka',
      description: info(p),
      image: origin + p.picture,
      alt: imageText(p),
      type: 'product',
      graph: [productData(p), crumb([...crumbs, [modelName(p), path]])],
    }
  if (path === directory)
    return {
      url,
      title: 'Tyre Catalogue by Brand, Size & Vehicle | HMTP Sri Lanka',
      description:
        'Compare ' +
        models.length +
        ' tyre models from ' +
        catalogueBrands.length +
        ' brands for ' +
        vehicleTypes.length +
        ' vehicle types. Filter by size, tread and construction, then request a quote from HMTP in Colombo.',
      image: origin + '/films/work-1.webp',
      alt: 'Wheel loader tyres at work',
      type: 'website',
      graph: [
        {
          '@type': 'CollectionPage',
          url,
          name: 'HMTP tyre catalogue',
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: models.length,
            itemListElement: models.map((t, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: modelName(t),
              url: origin + modelPath(t),
            })),
          },
        },
        crumb(crumbs),
      ],
    }
  return {
    url,
    title: 'OTR & Industrial Tyres in Sri Lanka | Heavy Machinery Tyre Point',
    description:
      'Find tyres for cars, motorcycles, three wheelers, trucks and machinery by size or brand. Compare specifications and request a quote from Heavy Machinery Tyre Point in Colombo.',
    image: origin + '/films/work-0.webp',
    alt: 'Heavy machinery tyre in motion',
    type: 'website',
    graph: [
      store,
      {
        '@type': 'WebSite',
        url,
        name: shop,
        alternateName: 'HMTP',
        inLanguage: 'en-LK',
        publisher: { '@id': store['@id'] },
      },
    ],
  }
}
const html = (v) =>
  v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function headFor(path) {
  const { title, description, url, image, alt, type, graph } = metadata(path)
  const tags = {
    'og:site_name': shop,
    'og:locale': 'en_LK',
    'og:type': type,
    'og:title': title,
    'og:description': description,
    'og:url': url,
    'og:image': image,
    'og:image:alt': alt,
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': alt,
  }
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll(
    '<',
    '\\u003c',
  )
  return [
    '<title>' + html(title) + '</title>',
    '<meta name="description" content="' + html(description) + '">',
    '<link rel="canonical" href="' + url + '">',
    ...Object.entries(tags).map(
      ([name, value]) =>
        '<meta ' +
        (name.startsWith('og:') ? 'property' : 'name') +
        '="' +
        name +
        '" content="' +
        html(value) +
        '">',
    ),
    '<script type="application/ld+json">' + json + '</script>',
  ].join('\n    ')
}
