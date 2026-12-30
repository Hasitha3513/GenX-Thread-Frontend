import ts from 'typescript'
import { readFileSync, readdirSync } from 'node:fs'
import { relative, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function boundary(source, target) {
  const feature = /^features\/([^/]+)\//.exec(target)?.[1]
  if (
    feature &&
    !source.startsWith('features/' + feature + '/') &&
    !/^features\/[^/]+\/index\.(ts|js|tsx|jsx)$/.test(target)
  )
    return 'Import this feature through its public interface'
  if (source.startsWith('components/') && !/^(components|styles|utils|stores|types|hooks)\//.test(target))
    return 'Shared UI cannot depend on business modules'
  if (source.startsWith('domain/') && !/^(domain|types|utils)\//.test(target))
    return 'The domain must be independent of views and infrastructure'
  if (
    source.startsWith('services/') &&
    (/^(app|features|components|layouts)\//.test(target) || /\.[jt]sx$/.test(target))
  )
    return 'Services cannot depend on the UI'
  if (
    source.startsWith('features/') &&
    target.startsWith('commerce/') &&
    !['commerce/workspace.js', 'commerce/context.jsx'].includes(target)
  )
    return 'Use the commerce public interface'
  if (source.startsWith('features/') && target.startsWith('app/') && !target.startsWith('app/config/'))
    return 'Features cannot import their application shell'
  return ''
}
export function cycles(graph) {
  const seen = new Set(),
    path = [],
    active = new Set(),
    errors = []
  function visit(n) {
    if (active.has(n)) {
      errors.push(path.slice(path.indexOf(n)).concat(n).join(' → '))
      return
    }
    if (seen.has(n)) return
    seen.add(n)
    active.add(n)
    path.push(n)
    for (const dep of graph.get(n) || []) visit(dep)
    path.pop()
    active.delete(n)
  }
  for (const n of graph.keys()) visit(n)
  return errors
}
export function inspect(root) {
  const extensions = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js', '/index.tsx', '/index.jsx']
  const files = new Set(
    readdirSync(root, { recursive: true })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /\.[jt]sx?$/.test(name)),
  )
  const graph = new Map(),
    errors = []
  for (const source of files) {
    const deps = new Set()
    const ast = ts.createSourceFile(
      source,
      readFileSync(resolve(root, source), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
    function node(n) {
      const spec =
        ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
          ? n.moduleSpecifier
          : ts.isCallExpression(n) &&
              (n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText() === 'require')
            ? n.arguments[0]
            : null
      if (spec && ts.isStringLiteralLike(spec)) {
        const name = spec.text
        if (name.startsWith('.') || name.startsWith('@/')) {
          const base = relative(
            root,
            resolve(root, ...(name.startsWith('@/') ? [name.slice(2)] : [dirname(source), name])),
          ).replaceAll('\\', '/')
          const target = extensions.map((x) => base + x).find((t) => files.has(t))
          if (!target) {
            if (!/\.(css|json|webp|svg)$/.test(name)) errors.push(source + ' unresolved ' + name)
          } else {
            const issue = boundary(source, target)
            if (issue) errors.push(source + ' → ' + target + ' ' + issue)
            if (!n.isTypeOnly) deps.add(target)
          }
        }
      }
      ts.forEachChild(n, node)
    }
    node(ast)
    graph.set(source, deps)
  }
  return {
    files: files.size,
    edges: [...graph.values()].reduce((s, v) => s + v.size, 0),
    errors: [...errors, ...cycles(graph)],
  }
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = inspect(resolve('src'))
  console.log(report)
  if (report.errors.length) process.exitCode = 1
}
