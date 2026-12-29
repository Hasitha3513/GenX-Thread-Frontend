import React, { useState } from 'react'
import { Desk, useApp } from '../suite/kit'
import { Library } from './Showcase'
import './care.css'
export function TyreCare() {
  const { user } = useApp()
  const views = { 'Product library': Library }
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
