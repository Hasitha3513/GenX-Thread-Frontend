import { catalogue, groupPatterns, variantList } from './catalogue.js'

export const directory = '/tyres/'
export const models = groupPatterns(catalogue).map(([p]) => p)
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/\+/g, '-plus')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const modelName = (p) => p.brand + ' ' + p.name
export const modelPath = (p) => directory + slug(modelName(p)) + '/'
export function variantPath(p) {
  return modelPath(p) + (variantList(p)[0].id === p.id ? '' : '?variant=' + encodeURIComponent(p.id))
}
export const vehiclePages = [...new Set(catalogue.map((p) => p.category))].map((category) => ({
  category,
  path: '/vehicles/' + slug(category) + '/',
  variants: catalogue.filter((p) => p.category === category),
}))
export const routes = ['/', directory, ...models.map(modelPath), ...vehiclePages.map((v) => v.path)]
export const normalizePath = (path) => path.replace(/\/index\.html$/, '/').replace(/\/$/, '') + '/'
export const modelForPath = (path) => models.find((p) => modelPath(p) === normalizePath(path))
export const imageText = (p) => modelName(p) + ' tyre for ' + p.category.toLowerCase()
