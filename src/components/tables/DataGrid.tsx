import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, SlidersHorizontal, ArrowUp, ArrowDown } from 'lucide-react'
import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { useTablePreferences } from '../../stores/tablePreferences'
import { SearchBox } from '../forms/SearchBox'
import { Empty } from '../feedback/Empty'
import './grid.css'

export type GridProps<T> = {
  cols: string[]
  rows: T[]
  draw: (item: T) => ReactNode[]
  csv?: (item: T) => unknown[]
  download: (name: string, rows: unknown[][]) => void
  filename?: string
  tools?: ReactNode
  compact?: boolean
  initial?: string
  pageSize?: number
}
const collate = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const numeric = /^(?:Rs\.\s*)?[-+]?[\d,]+(?:\.\d+)?%?$/
function compare(a: unknown, b: unknown) {
  const left = String(a ?? '').trim(),
    right = String(b ?? '').trim()
  if (numeric.test(left) && numeric.test(right))
    return Number(left.replace(/Rs\.|,|%/g, '')) - Number(right.replace(/Rs\.|,|%/g, ''))
  return collate.compare(left, right)
}
function cellText(value: unknown): string {
  if (value == null || typeof value === 'boolean') return ''
  if (Array.isArray(value)) return value.map(cellText).join(' ')
  if (typeof value === 'object') {
    if ('props' in value && typeof value.props === 'object' && value.props && 'children' in value.props)
      return cellText(value.props.children)
    return ''
  }
  return String(value)
}
const noHidden: number[] = []
export function DataGrid<T>({
  cols,
  rows,
  draw,
  filename = 'HMTP',
  csv,
  download,
  tools,
  compact = false,
  initial = '',
  pageSize = 12,
}: GridProps<T>) {
  const [q, find] = useState(initial),
    [page, to] = useState(0)
  const [sorting, sort] = useState<SortingState>([])
  const [picked, select] = useState<Set<T> | null>(null)
  const optionsId = useId()
  const view = useRef<HTMLButtonElement>(null)
  const [options, configure] = useState(false)
  const signature = JSON.stringify([filename, cols])
  const hidden = useTablePreferences((s) => (compact ? noHidden : (s.hidden[signature] ?? noHidden)))
  const toggle = useTablePreferences((s) => s.toggle),
    reset = useTablePreferences((s) => s.reset)
  const data = useMemo(() => {
    const term = q.trim().toLowerCase()
    return term ? rows.filter((row) => JSON.stringify(row).toLowerCase().includes(term)) : rows
  }, [q, rows])
  const columns = useMemo<ColumnDef<T>[]>(
    () =>
      cols.map((title, i) => ({
        id: String(i),
        header: title,
        accessorFn: (row) => {
          const values = Array.isArray(row) ? row : csv ? csv(row) : draw(row)
          return cellText(values[i])
        },
        sortingFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
        enableSorting: !compact && !!title && title !== 'Actions',
        sortDescFirst: false,
      })),
    [cols, compact, csv, draw],
  )
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: { sorting },
    autoResetPageIndex: false,
    onSortingChange: (change) => {
      sort(change)
      to(0)
    },
  })
  const sorted = table.getRowModel().rows
  const last = Math.max(0, Math.ceil(sorted.length / pageSize) - 1),
    current = Math.min(last, page)
  const visible = compact ? sorted : sorted.slice(current * pageSize, (current + 1) * pageSize)
  const scope = picked ? sorted.filter((row) => picked.has(row.original)) : sorted
  const shown = (i: number) => !hidden.includes(i)
  const sortable = (i: number) => table.getColumn(String(i))?.getCanSort()
  const name = filename.replaceAll('-', ' ')
  return (
    <div className={compact ? 'grid-box' : 'grid-box records'}>
      {!compact && (
        <>
          <div className="grid-tools noprint">
            <SearchBox
              value={q}
              onChange={(value) => {
                find(value)
                to(0)
              }}
            />
            {tools}
            <button
              type="button"
              className="btn grid-config"
              ref={view}
              aria-expanded={options}
              aria-controls={options ? optionsId : undefined}
              onClick={() => configure(!options)}
            >
              <SlidersHorizontal aria-hidden="true" />
              View
            </button>
            {csv && (
              <button
                type="button"
                className="btn"
                disabled={!scope.length}
                onClick={() => download(filename, [cols, ...scope.map((row) => csv(row.original))])}
              >
                <Download aria-hidden="true" />
                {picked ? 'CSV (' + scope.length + ')' : 'CSV'}
              </button>
            )}
          </div>
          {options && (
            <section
              id={optionsId}
              aria-label="Table options"
              className="table-options noprint"
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                event.stopPropagation()
                configure(false)
                view.current?.focus()
              }}
            >
              <div className="row wrap">
                <label>
                  Sort by{' '}
                  <select
                    aria-label="Sort by"
                    value={sorting[0]?.id ?? ''}
                    onChange={(e) => {
                      sort(e.target.value ? [{ id: e.target.value, desc: false }] : [])
                      to(0)
                    }}
                  >
                    <option value="">Original order</option>
                    {cols.map(
                      (title, i) =>
                        shown(i) &&
                        sortable(i) && (
                          <option key={i} value={i}>
                            {title}
                          </option>
                        ),
                    )}
                  </select>
                </label>
                {sorting[0] && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      sort((list) => list.map((x) => ({ ...x, desc: !x.desc })))
                      to(0)
                    }}
                  >
                    {sorting[0].desc ? 'Descending' : 'Ascending'}
                  </button>
                )}
                {csv && (
                  <button type="button" className="btn" onClick={() => select(picked ? null : new Set())}>
                    {picked ? 'Exit selection' : 'Select rows'}
                  </button>
                )}
                {picked && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => select(scope.length === sorted.length ? new Set() : new Set(data))}
                  >
                    {scope.length === sorted.length ? 'Clear selection' : 'Select all results'}
                  </button>
                )}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    reset(signature)
                    sort([])
                    select(null)
                    to(0)
                  }}
                >
                  Reset view
                </button>
              </div>
              <fieldset>
                <legend>Visible columns</legend>
                {cols.map(
                  (title, i) =>
                    !!title &&
                    i > 0 &&
                    title !== 'Actions' && (
                      <label key={i}>
                        <input
                          type="checkbox"
                          checked={shown(i)}
                          onChange={() => {
                            toggle(signature, i)
                            if (sorting[0]?.id === String(i)) sort([])
                          }}
                        />
                        {title}
                      </label>
                    ),
                )}
              </fieldset>
              {csv && (
                <small>CSV includes all export fields for {picked ? 'selected' : 'matching'} rows.</small>
              )}
            </section>
          )}
        </>
      )}
      <div className="scroll">
        <table aria-label={name + ' records'}>
          <thead>
            <tr>
              {cols.map((title, i) => {
                if (!shown(i)) return null
                const col = table.getColumn(String(i)),
                  dir = col?.getIsSorted()
                return (
                  <th
                    key={i}
                    scope="col"
                    aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                  >
                    {col?.getCanSort() ? (
                      <button type="button" className="table-sort" onClick={col.getToggleSortingHandler()}>
                        {title}
                        {dir === 'asc' ? <ArrowUp /> : dir === 'desc' ? <ArrowDown /> : null}
                      </button>
                    ) : (
                      title || <span className="grid-sr">Actions</span>
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const item = row.original
              return (
                <tr key={row.id}>
                  {draw(item).map(
                    (cell, i) =>
                      shown(i) && (
                        <td key={i} data-field={cols[i]}>
                          {picked && i === 0 && (
                            <input
                              type="checkbox"
                              className="grid-select"
                              aria-label={'Select row ' + (row.index + 1)}
                              checked={picked.has(item)}
                              onChange={() => {
                                const next = new Set(picked)
                                if (!next.delete(item)) next.add(item)
                                select(next)
                              }}
                            />
                          )}
                          {cell}
                        </td>
                      ),
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!visible.length && <Empty />}
      {!compact && (
        <div className="between pagination noprint">
          <span aria-live="polite">
            {sorted.length} records{picked ? ' · ' + scope.length + ' selected' : ''}
          </span>
          <div className="row">
            <button
              type="button"
              className="icon"
              aria-label="Previous page"
              disabled={!current}
              onClick={() => to(current - 1)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite" aria-atomic="true">
              <span className="grid-sr">Page </span>
              {current + 1} / {last + 1}
            </span>
            <button
              type="button"
              className="icon"
              aria-label="Next page"
              disabled={current >= last}
              onClick={() => to(current + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
