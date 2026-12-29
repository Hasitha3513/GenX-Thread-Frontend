import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Provider } from '../src/commerce/context.jsx'
export { readSession, signIn } from '../src/commerce/context.jsx'
import ERP from '../src/commerce/erp/ERP.jsx'
import Store from '../src/commerce/Store.jsx'
export const render = (section, account = false) =>
  renderToStaticMarkup(<Provider>{section === 'erp' ? <ERP /> : <Store account={account} />}</Provider>)

import { Request } from '../src/Request.jsx'
export const renderRequest = (type) => renderToStaticMarkup(<Request context={{ type }} />)

import { Scene } from '../src/seasons/Season'
export const renderDesign = (season, design, placement) =>
  renderToStaticMarkup(
    <Scene season={season} design={design} placement={placement} messages={['Custom message', '', '']} />,
  )
