import { tenderDefaults } from './orders.js'
import { pettyDefaults } from './petty.js'
import { statementDefaults } from './statements.js'
import { defaultPlan } from './rewards.js'
import { initialTaxes } from './billing.js'
// Opening balances also migrate old browser databases without inventing receipt dates.
import { prepareTyres } from '../tyreProfile.js'
export function upgrade(db) {
  prepareTyres(db)
  for (const branch of db.branches || []) prepareTyres(branch)
  db.ops ??= []
  db.agents ??= [
    { id: 'agent', name: 'Kasun Silva', phone: '077 000 0021', areas: ['Colombo', 'Gampaha'], active: true },
    { id: 'agent2', name: 'Anu Fernando', phone: '077 000 0022', areas: ['Kandy', 'Matale'], active: true },
    { id: 'agent3', name: 'Dilan Perera', phone: '077 000 0023', areas: ['Galle', 'Matara'], active: true },
  ]
  db.tenders ??= tenderDefaults()
  db.pettyPolicy ??= pettyDefaults()
  db.vouchers ??= []
  db.statements ??= statementDefaults()
  db.points ??= []
  db.rewardPlan ??= defaultPlan()
  db.credit ??= [{ id: 'customer', limit: 500000, days: 30, enabled: true }]
  db.journals ??= []
  db.closedThrough ??= ''
  db.taxes ??= initialTaxes()
  db.settings.capital ??= 10000000
  db.deals ??= []
  db.payouts ??= []
  db.plans ??= []
  db.cheques ??= []
  db.batches ??= db.products.map((p) => ({
    id: 'OPEN-' + p.id,
    sku: p.id,
    code: 'Opening',
    date: '',
    shop: p.shop,
    depot: p.depot,
    cost: p.cost,
    ref: 'Opening balance',
  }))
  return db
}
