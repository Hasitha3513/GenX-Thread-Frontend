import React, { useState } from 'react'
import { fitted, activeSensors, sensorState, wearPlan } from './workshop'
import { Desk, useApp, dateKey, records } from '../suite/kit'
import { Wear, Sensors, Duals, Damage } from './Workshop'
import { Demand, Offers, Suppliers } from './Commercial'
import { Library } from './Showcase'
import './care.css'
export function CareReminders() {
  const { db, user } = useApp()
  if (!['Manager', 'Sales'].includes(user.role)) return null
  const warnings = activeSensors(db).filter((x) => ['High', 'Low'].includes(sensorState(db, x)?.state)).length
  const reviews = fitted(db).filter((f) => {
    const plan = wearPlan(db, f, dateKey())
    return (
      plan.state === 'Review now' ||
      (plan.scheduled && (plan.scheduled.due <= dateKey() || plan.scheduled.at <= plan.meter))
    )
  }).length
  const cases = records(db, 'damageCase').filter((x) => x.status === 'Review required').length
  return warnings || reviews || cases ? (
    <a className="panel between wrap" href="#tyre-care">
      <b>Tyre care · Needs attention</b>
      <span>
        Pressure alerts {warnings} · Reviews due {reviews} · Damage photos {cases}
      </span>
    </a>
  ) : null
}
export function TyreCare() {
  const { user } = useApp()
  const views = {
    'Product library': Library,
    ...(user.role === 'Sales' ? {} : { Demand, 'Supplier quality': Suppliers }),
    ...(user.role === 'Manager' ? { 'Age offers': Offers } : {}),
    ...(user.role === 'Inventory'
      ? {}
      : { 'Wear & hours': Wear, TPMS: Sensors, 'Dual wheels': Duals, 'Damage photos': Damage }),
  }
  const [active, choose] = useState('Product library')
  const View = views[active] || Library
  return (
    <Desk
      title="Tyre care"
      note="Manage product information, vehicle checks and stock decisions for this branch."
      tabs={Object.keys(views)}
      active={active}
      onTab={choose}
    >
      <View key={active} />
    </Desk>
  )
}
