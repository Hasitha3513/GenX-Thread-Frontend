// @ts-check
/** @typedef {{bin?: string, id:string, depot:number, shop:number, binPurpose?:string}} LocatedLot */
/** @typedef {{kind:string, status?:string, code?:string, capacity?:number, purpose?:string}} BinRecord */
/** @typedef {{ops?:BinRecord[],batches:LocatedLot[]}} Warehouse */
/** @param {Warehouse} db @param {string} code */
export const approvedBin = (db,code) => (db.ops||[]).find(r=>r.kind==='warehouseBin'&&r.code===code&&r.status==='Approved')
/** @param {Warehouse} db @param {string} code @param {string} [except] */
export const occupiedUnits = (db,code,except) => db.batches.filter(l=>l.bin===code&&l.id!==except).reduce((n,l)=>n+l.depot,0)
/** @param {Warehouse} db @param {string} code @param {number} qty @param {string} [except] */
export function checkBinCapacity(db,code,qty,except) {
  const bin=approvedBin(db,code)
  if(bin && occupiedUnits(db,code,except)+qty>(bin.capacity??0))throw Error('Warehouse bin capacity exceeded.')
}
