import React, { useState } from 'react'
import {
  Desk,
  useApp,
  Table,
  Metrics,
  Act,
  Field,
  Button,
  Form,
  num,
  select,
  note,
  when,
  Inputs,
  money,
  dateKey,
  records,
  label,
} from '../suite/kit'
import './board.css'
export {
  useApp,
  Table,
  Metrics,
  Act,
  Field,
  Button,
  Form,
  num,
  select,
  note,
  when,
  Inputs,
  money,
  dateKey,
  records,
  label,
}
export const txt = (key, title, optional = false) => [key, title, 'text', '', { maxLength: 150, optional }]
export const csv = (key, title) => [key, title, 'textarea']
export const sku = (db, key = 'sku', title = 'Tyre') =>
  select(
    key,
    title,
    db.products.filter((p) => p.active && !p.verify),
    (p) => label(p) + ' · ' + p.id,
  )
export const party = (db) => select('party', 'Customer', db.customers)
export const supplier = (db) => select('supplier', 'Supplier', db.suppliers)
export const docs = (rows, key = 'doc', title = 'Invoice') =>
  select(key, title, rows, (d) => d.id + ' · ' + d.name + ' · ' + money(d.total))
export function Board({ title, subtitle, panels, initial = '' }) {
  const { user } = useApp()
  const visible = panels.filter(
    ([, , , roles]) => user.role === 'Manager' || !roles || roles.includes(user.role),
  )
  const [selected, choose] = useState(initial)
  const [active, help, Panel] = visible.find((p) => p[0] === selected) || visible[0] || []
  return (
    <Desk title={title} note={subtitle} tabs={visible.map((p) => p[0])} active={active} onTab={choose}>
      {Panel && (
        <section key={active} className="stack workboard">
          <div className="intro">
            <h2>{active}</h2>
            <p>{help}</p>
          </div>
          <Panel />
        </section>
      )}
    </Desk>
  )
}
export function Entry({ op, fields, params, children, disabled, success, wide = false }) {
  return (
    <Act op={op} primary fields={fields} params={params} disabled={disabled} success={success} wide={wide}>
      {children || op}
    </Act>
  )
}
export function Actions({ children }) {
  return <div className="row wrap noprint">{children}</div>
}
