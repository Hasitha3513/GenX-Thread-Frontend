// @ts-check
/** @template T @param {readonly T[]} items @param {(item:T)=>number} get */
export const sum = (items, get) => items.reduce((a, b) => a + get(b), 0)
