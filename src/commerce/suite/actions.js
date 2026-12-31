import { communicationControls } from '../advanced/communicationControls.js'
import { obligationControls } from '../governance/obligationControls.js'
import { recruitmentControls } from '../hr/recruitmentControls.js'
import { assetControls } from '../advanced/assetControls.js'
import { timeControlActions } from '../hr/timeControls.js'
import { replenishmentActions } from '../advanced/replenishment.js'
import { qualityControlActions } from '../advanced/qualityControls.js'
import { scenarioActions } from '../advanced/scenarioActions.js'
import { settlementActions } from '../advanced/settlement.js'
import { requireEntitlement } from '../../domain/rules/entitlements.js'
import { warehouseActions } from '../advanced/warehouse.js'
import { complianceActions } from '../governance/compliance.js'
import { procurementActions } from '../advanced/procurement.js'
import { governanceActions } from '../governance/actions.js'
import { grants } from '../access.js'
import { shopActions } from '../review/shop.js'
import { records, ensure, get } from './core.js'
import { counterActions } from './counter.js'
import { inventoryActions } from './stock.js'
import { financeActions } from './finance.js'
import { workshopActions } from './garage.js'
import { crmActions, free } from './crm.js'
import { managementActions } from './management.js'
import { checkOperator, sharedActions } from '../advanced/shared.js'
import { sourcingActions } from '../advanced/sourcing.js'
import { serviceActions } from '../advanced/service.js'
import { tradeActions } from '../advanced/trade.js'
import { treasuryActions } from '../advanced/treasury.js'
import { engagementActions } from '../advanced/engagement.js'
import { planningActions } from '../advanced/planning.js'
import { fleetActions } from '../review/fleet.js'
import { officeActions } from '../review/office.js'
import { tyreActions } from '../tyres/actions.js'
import { resourceActions } from '../care/resources.js'
import { workshopChecks } from '../care/workshop.js'
import { commercialActions } from '../care/commercial.js'
import { peopleActions } from '../hr/people.js'
import { payrollActions } from '../hr/payroll.js'
import { talentActions } from '../hr/lifecycle.js'
import { flows, stages, operationName, processControl } from '../../domain/operations/registry.ts'
import { taxRegister } from '../billing.js'
import { ledger } from '../books.js'
const controlActions = Object.fromEntries(flows.flatMap(flow=>stages.map(stage=>[
  operationName(flow,stage), [flow.roles, ctx=>processControl({
    ...ctx,
    available:sku=>free(ctx.db,get(ctx.db.products,sku),ctx.day),
    addPayItem:a=>{
      checkOperator(ctx.db,ctx.u,{type:'operation',op:'Add pay item'},ctx.day)
      return payrollActions['Add pay item'][1]({...ctx,a})
    },
    reorder:a=>{
      checkOperator(ctx.db,ctx.u,{type:'operation',op:'Propose reorder policy'},ctx.day)
      return replenishmentActions['Propose reorder policy'][1]({...ctx,a})
    },
    tax:(from,to)=>taxRegister(ctx.db,from,to), ledger:(from,to)=>ledger(ctx.db,from,to),
  },flow,stage)]
])))
const operations = {
  ...controlActions,
  ...communicationControls,
  ...obligationControls,
  ...recruitmentControls,
  ...assetControls,
  ...timeControlActions,
  ...replenishmentActions,
  ...qualityControlActions,
  ...scenarioActions,
  ...settlementActions,
  ...warehouseActions,
  ...complianceActions,
  ...procurementActions,
  ...governanceActions,
  ...talentActions,
  ...peopleActions,
  ...payrollActions,
  ...commercialActions,
  ...workshopChecks,
  ...resourceActions,
  ...tyreActions,
  ...officeActions,
  ...fleetActions,
  ...shopActions,
  ...planningActions,
  ...engagementActions,
  ...treasuryActions,
  ...tradeActions,
  ...serviceActions,
  ...sourcingActions,
  ...sharedActions,
  ...managementActions,
  ...crmActions,
  ...workshopActions,
  ...financeActions,
  ...inventoryActions,
  ...counterActions,
}
export function roleCommands(role) {
  return [
    ...grants[role].filter((k) => k !== 'operation'),
    ...Object.entries(operations)
      .filter(([, entry]) => entry[0].includes(role))
      .map(([name]) => 'op:' + name),
  ]
}
export function operation(ctx) {
  const { db, u, a, day, next } = ctx
  requireEntitlement(db, a.op, day)
  const entry = Object.hasOwn(operations, a.op) && operations[a.op]
  ensure(
    entry && (u.role === 'Manager' || entry[0].includes(u.role)),
    'This action is unavailable for your role.',
  )
  const rows = (kind) => records(db, kind)
  const find = (kind, id = a.id) => get(rows(kind), id)
  const add = (kind, data, prefix = 'OP') => {
    const row = { ...data, id: next(prefix), date: day, user: u.id, kind }
    db.ops.unshift(row)
    return row
  }
  const result = entry[1]({ ...ctx, rows, find, add, roleCommands })
  return { ref: result.id, event: a.op }
}
