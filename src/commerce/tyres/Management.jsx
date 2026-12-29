import { Reader } from '../care/Reader'
import React, { useState } from 'react'
import { Plus, FolderTree, FolderPlus, ScanBarcode, Settings2, Pencil } from 'lucide-react'
import { useApp, Form, Field, SearchBox, Grid, Badge } from '../context'
import { Page } from '../../components/common/Page'
import { Act, Metrics, note } from '../suite/kit'
import { stock, label, dateKey, item } from '../domain.js'
import { free } from '../suite/crm.js'
import { records, days, total } from '../suite/core.js'
import { dotDate } from '../suite/stock.js'
import {
  defaultCategories,
  groupsOf,
  groupOf,
  groupPath,
  lineage,
  belongs,
  visibleGroup,
  featureChoices,
  featureTitles,
  treads,
  seasons,
} from '../../tyreProfile.js'
import { TreadIcon, TyreSpecs } from '../../TreadPicker'
import './management.css'
const groupOptions = (db, filter = () => true) =>
  groupsOf(db)
    .filter(filter)
    .map((x) => [x.id, groupPath(db, { tyreGroup: x.id })])
    .sort((a, b) => a[1].localeCompare(b[1]))
export function CategorySelect({ db, value, onChange, all = 'All tyre categories' }) {
  return (
    <select aria-label="Tyre category" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {groupOptions(db).map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  )
}
function EditCategory({ row, parent }) {
  const { db, run } = useApp()
  return (
    <Form
      button="Save category"
      submit={(data) =>
        run({ ...data, op: 'Save tyre category', id: row?.id, type: 'operation' }, 'Category saved')
      }
    >
      <Field name="name" title="Category name" required maxLength={80} defaultValue={row?.name} />
      <Field
        name="parent"
        title="Parent category"
        defaultValue={row?.parent ?? parent ?? ''}
        options={[
          ['', 'Top level'],
          ...groupOptions(db, (x) => !lineage(db, x.id).some((y) => y.id === row?.id)),
        ]}
      />
      <Field
        name="visible"
        title="Online store"
        defaultValue={row?.visible === false ? 'Hide' : 'Show'}
        options={['Show', 'Hide']}
      />
      <p>
        Hiding a category removes its entire group from the online store. ERP quantities, receipts and
        previous orders stay intact.
      </p>
    </Form>
  )
}
function Assign({ source, target }) {
  const { db, run } = useApp(),
    [q, set] = useState(''),
    [selected, pick] = useState([]),
    [group, filter] = useState(source || '')
  const rows = db.products.filter(
    (p) =>
      belongs(db, p, group) &&
      [p.id, label(p), p.category, p.tread, p.season, groupPath(db, p)]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  )
  return (
    <Form
      button={'Assign ' + selected.length + ' SKU(s)'}
      disabled={!selected.length}
      submit={(data) =>
        run({ ...data, skus: selected, op: 'Assign tyre category', type: 'operation' }, 'Tyres assigned')
      }
    >
      <Field
        required
        name="tyreGroup"
        title="Destination category"
        options={[
          ['', 'Choose destination'],
          ...groupOptions(db, (x) => visibleGroup(db, { tyreGroup: x.id })),
        ]}
        defaultValue={target || ''}
      />
      <div className="two">
        <CategorySelect db={db} value={group} onChange={filter} />
        <SearchBox value={q} onChange={set} placeholder="Find by SKU, size or pattern" />
      </div>
      <div className="between wrap">
        <button
          type="button"
          className="link"
          onClick={() => pick([...new Set([...selected, ...rows.map((p) => p.id)])])}
        >
          Select all {rows.length} matches
        </button>
        <button type="button" className="link" onClick={() => pick([])}>
          Clear selection ({selected.length})
        </button>
      </div>
      <div className="tyre-checklist">
        {rows.map((p) => (
          <label key={p.id}>
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={(e) =>
                pick(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))
              }
            />
            <span>
              {label(p)}
              <small>
                {p.id} · {groupPath(db, p)}
              </small>
            </span>
            <strong>{stock(p)}</strong>
          </label>
        ))}
      </div>
    </Form>
  )
}
export function Categories() {
  const { db, show, user } = useApp(),
    manager = user.role === 'Manager'
  const [q, search] = useState(''),
    [focus, choose] = useState(''),
    [recent, setRecent] = useState(false)
  const group = groupsOf(db),
    all = db.products
  const rows = groupOptions(db, (x) => !focus || lineage(db, x.id).some((y) => y.id === focus)).filter(
    ([, name]) => name.toLowerCase().includes(q.toLowerCase().trim()),
  )
  const edit = (row, parent) =>
    show(row ? 'Edit category' : 'New category', <EditCategory row={row} parent={parent} />)
  const assign = (source, target) => show('Assign tyres', <Assign source={source} target={target} />, true)
  return (
    <Page
      title="Tyre categories"
      note="Organise this branch’s inventory. Parent totals include all subcategories."
      actions={
        <>
          <a href="#inventory" className="btn">
            Inventory
          </a>
          <button className="btn" onClick={() => assign(focus)}>
            <ScanBarcode />
            Assign tyres
          </button>
          {manager && (
            <button className="btn gold" onClick={() => edit(null, focus)}>
              <FolderPlus />
              New category
            </button>
          )}
        </>
      }
    >
      <Metrics
        items={[
          ['Categories', group.length],
          ['SKUs', all.length],
          ['Units on hand', total(all, stock)],
          ['Hidden by category', all.filter((p) => !visibleGroup(db, p)).length],
        ]}
      />
      <section className="panel stack">
        <div className="between wrap">
          <div className="row wrap">
            <CategorySelect db={db} value={focus} onChange={choose} />
            <SearchBox value={q} onChange={search} placeholder="Search categories" />
          </div>
          <button className="btn" onClick={() => setRecent(!recent)}>
            {recent ? 'Categories' : 'Change history'}
          </button>
        </div>
        {recent ? (
          <Grid
            cols={['Date', 'User', 'Action', 'Category', 'Details']}
            rows={db.ops.filter((x) => ['categoryChange', 'categoryAssignment'].includes(x.kind))}
            draw={(x) => [
              x.date,
              x.user,
              x.changes ? 'Assigned' : !x.before ? 'Created' : !x.after ? 'Removed' : 'Updated',
              x.target,
              x.changes
                ? x.changes.map((c) => c.sku).join(', ')
                : [x.before, x.after]
                    .filter(Boolean)
                    .map((r) => [r.name, r.parent || 'Root', r.visible ? 'Visible' : 'Hidden'].join(' · '))
                    .join(' → '),
            ]}
          />
        ) : (
          <div className="tyre-tree">
            {rows.map(([id, path]) => {
              const r = group.find((x) => x.id === id),
                depth = lineage(db, id).length - 1
              const items = all.filter((p) => belongs(db, p, id)),
                shown = visibleGroup(db, { tyreGroup: id }),
                canRemove =
                  !items.length &&
                  !group.some((x) => x.parent === id) &&
                  !defaultCategories().some((x) => x.id === id)
              return (
                <div
                  className={'tyre-tree-row' + (depth ? '' : ' trunk')}
                  key={id}
                  style={{ '--level': depth }}
                >
                  <div className="tyre-tree-label">
                    <FolderTree size={18} />
                    <div>
                      <b>{r.name}</b>
                      <small>
                        {!shown ? (r.visible ? 'Hidden by parent' : 'Hidden') : 'Visible'} · {id}
                      </small>
                    </div>
                  </div>
                  <div className="tyre-numbers">
                    <strong>{items.length} SKUs</strong>
                    <small>
                      {Math.max(
                        0,
                        total(items, (p) => Math.max(0, free(db, p, dateKey()))),
                      )}{' '}
                      available / {total(items, stock)} on hand
                    </small>
                  </div>
                  <div className="row wrap">
                    <button className="btn sm" onClick={() => assign('', id)}>
                      Assign
                    </button>
                    {manager && (
                      <>
                        <button className="btn sm" aria-label={'Edit ' + path} onClick={() => edit(r)}>
                          <Pencil />
                          Edit
                        </button>
                        {depth < 4 && (
                          <button
                            className="btn sm"
                            title="Add subcategory"
                            aria-label={'Add under ' + path}
                            onClick={() => edit(null, id)}
                          >
                            <Plus />
                          </button>
                        )}
                        {canRemove && (
                          <Act
                            op="Remove tyre category"
                            params={{ id }}
                            info={<p>Remove the empty category {r.name}?</p>}
                          >
                            Remove
                          </Act>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )
            })}
            {!rows.length && <p>No matching categories.</p>}
          </div>
        )}
      </section>
    </Page>
  )
}
export function ProductProperties({ p }) {
  const { db } = useApp(),
    [tread, set] = useState(p?.tread || ''),
    [season, pick] = useState(p?.season || '')
  const select = (k) => (
    <Field
      key={k}
      title={featureTitles[k]}
      name={k}
      options={[['', 'Not specified'], ...new Set([...featureChoices[k], p?.[k]].filter(Boolean))]}
      defaultValue={p?.[k] || ''}
      onChange={
        k === 'tread' ? (e) => set(e.target.value) : k === 'season' ? (e) => pick(e.target.value) : undefined
      }
    />
  )
  return (
    <fieldset className="tyre-fieldset">
      <legend>Category & tyre features</legend>
      <Field
        name="tyreGroup"
        title="Tyre category"
        required
        defaultValue={p ? groupOf(p) : ''}
        options={[
          ['', 'Choose a category'],
          ...groupOptions(db, (x) => x.id === p?.tyreGroup || visibleGroup(db, { tyreGroup: x.id })),
        ]}
      />
      <div className="two">
        {select('tread')}
        {select('season')}
      </div>
      {treads.includes(tread) && (
        <div className="tyre-preview">
          <TreadIcon type={tread} />
          <b>{tread}</b>
          <span>Illustrative tread</span>
        </div>
      )}
      <div className="two">
        {['layout', 'terrain', 'position', 'tube'].map(select)}
        {['loadIndex', 'speedSymbol', 'depth'].map((k) => (
          <Field
            key={k}
            title={featureTitles[k]}
            name={k}
            defaultValue={p?.[k]}
            placeholder={{ loadIndex: '156/150', speedSymbol: 'K', depth: '14.5' }[k]}
          />
        ))}
      </div>
      <Field
        title="Customer-facing features"
        name="features"
        maxLength={260}
        placeholder="Verified details from the sidewall or supplier"
        defaultValue={p?.features}
      />
      <Field
        title="Specification source"
        name="specSource"
        maxLength={150}
        required={!!season}
        placeholder="Supplier specification or reference"
        defaultValue={p?.specSource}
      />
    </fieldset>
  )
}
export function ProductFeatures({ p }) {
  const { db } = useApp()
  return (
    <>
      <p>
        {groupPath(db, p)}
        {!visibleGroup(db, p) && ' · Hidden from store'}
      </p>
      <TyreSpecs p={p} />
      {p.specSource && <small>Source · {p.specSource}</small>}
    </>
  )
}
export function FeatureFilters({ db, filters, set }) {
  const change = (key, value) => set({ ...filters, [key]: value })
  return (
    <>
      <CategorySelect db={db} value={filters.tyreGroup || ''} onChange={(v) => change('tyreGroup', v)} />
      {[
        ['tread', [...treads, 'Other']],
        ['season', seasons],
      ].map(([k, opts]) => (
        <select
          key={k}
          aria-label={featureTitles[k]}
          value={filters[k] || ''}
          onChange={(e) => change(k, e.target.value)}
        >
          <option value="">All {k === 'tread' ? 'patterns' : 'seasons'}</option>
          {opts.map((x) => (
            <option key={x}>{x}</option>
          ))}
          <option value="unknown">Not specified</option>
        </select>
      ))}
    </>
  )
}
export function matchesFeatures(db, p, f) {
  return (
    belongs(db, p, f.tyreGroup) && ['tread', 'season'].every((k) => !f[k] || (p[k] || 'unknown') === f[k])
  )
}
export function LotFields({ lot, po = false }) {
  const { db } = useApp()
  const [dot, setDot] = useState(lot?.dot || '')
  return (
    <>
      <details className="care-scan">
        <summary>Read DOT from a photo</summary>
        <Reader batch use={(m) => setDot(m.dot)} />
      </details>
      <div className="two">
        <Field
          title="DOT week / year (WWYY)"
          name="dot"
          pattern="[0-9]{4}"
          maxLength={4}
          placeholder="1225"
          value={dot}
          onChange={(e) => setDot(e.target.value)}
        />
        <Field title="Storage bin" name="bin" maxLength={48} defaultValue={lot?.bin} />
      </div>
      <div className="two">
        {!po && (
          <Field
            title="Supplier"
            name="supplier"
            defaultValue={lot?.supplier || ''}
            options={[['', 'Not recorded'], ...db.suppliers.map((s) => [s.id, s.name])]}
          />
        )}
        <Field title="Country of origin" name="origin" maxLength={60} defaultValue={lot?.origin} />
      </div>
      <small>Optional. Leave DOT blank if manufacture weeks differ. Record each serial separately.</small>
    </>
  )
}
export const lotState = (b) =>
  b.recall ? 'Recall' : b.qualityHold ? 'Quality hold' : !stock(b) ? 'Depleted' : 'Available'
export function LotProfile({ b }) {
  const { db, show, user } = useApp()
  const p = item(db, b.sku),
    related = records(db, 'unit').filter((x) => x.batch === b.id),
    events = records(db, 'batchReview').filter((x) => x.batch === b.id)
  const supplier = db.suppliers.find((x) => x.id === b.supplier)
  return (
    <section className="stack">
      <div className="between wrap">
        <b>
          {groupPath(db, p)} · {p.tread || 'Pattern unspecified'}
        </b>
        <Badge>{lotState(b)}</Badge>
      </div>
      <div className="two">
        <div>
          DOT ·{' '}
          {b.dot
            ? b.dot + ' · ' + Math.floor(days(dotDate(b.dot), dateKey()) / 7) + ' weeks'
            : 'Not recorded'}
          <small>
            {supplier?.name || 'Supplier unspecified'} · {b.origin || 'Origin unspecified'}
          </small>
        </div>
        <div>
          Bin · {b.bin || 'Unassigned'}
          <small>{related.length} registered serials</small>
        </div>
      </div>
      <div className="row wrap">
        <button className="btn" onClick={() => show('Edit batch details', <LotEditor lot={b} />)}>
          <Settings2 />
          Edit batch
        </button>
        {b.qualityHold && user.role !== 'Manager' ? (
          <small>Manager release required</small>
        ) : (
          !!(stock(b) || b.qualityHold) && (
            <Act
              op="Review batch"
              title={b.qualityHold ? 'Release quality hold' : 'Place quality hold'}
              params={{ id: b.id, action: b.qualityHold ? 'Release' : 'Hold' }}
              info={
                <p>
                  {b.qualityHold
                    ? 'Releasing a quality hold keeps any recall in force.'
                    : 'Blocks sale, issue and dispatch of this batch.'}
                </p>
              }
              fields={[note()]}
            >
              {b.qualityHold ? 'Release hold' : 'Hold batch'}
            </Act>
          )
        )}
      </div>
      {events.length > 0 && (
        <details>
          <summary>Batch history · {events.length}</summary>
          {events.map((x) => (
            <p key={x.id}>
              {x.date} · {x.user} · {x.action} · {x.note}
              {x.after &&
                ' · ' +
                  [x.after.dot, x.after.bin, x.after.supplier, x.after.origin].filter(Boolean).join(' / ')}
            </p>
          ))}
        </details>
      )}
      {related.length > 0 && (
        <details>
          <summary>Serial trace</summary>
          {related.map((x) => (
            <p key={x.id}>
              {x.serial} · {x.status} · DOT {x.dot} · {x.invoice}
            </p>
          ))}
        </details>
      )}
    </section>
  )
}
function LotEditor({ lot }) {
  const { run, db } = useApp()
  return (
    <Form
      button="Save batch"
      submit={(data) =>
        run({ ...data, type: 'operation', op: 'Update batch details', id: lot.id }, 'Batch saved')
      }
    >
      <LotFields
        lot={lot}
        po={!!lot.supplier && db.docs.some((x) => x.id === lot.ref && x.type === 'Purchase')}
      />
      <Field name="note" required title="Reason for update" maxLength={240} />
    </Form>
  )
}
