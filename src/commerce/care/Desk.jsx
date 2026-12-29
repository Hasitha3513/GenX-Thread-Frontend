import React, { useState } from 'react'
import { Desk, useApp } from '../suite/kit'
import { Wear, Sensors, Duals, Damage } from './Workshop'
import { Demand, Offers, Suppliers } from './Commercial'
import { Library } from './Showcase'
import './care.css'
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
