import { create } from 'zustand'
type Preferences = {
  hidden: Record<string, number[]>
  toggle: (key: string, index: number) => void
  reset: (key: string) => void
}
// Only presentation preferences live here. No records, search terms or account data.
export const useTablePreferences = create<Preferences>((set) => ({
  hidden: {},
  toggle: (key, index) =>
    set(({ hidden }) => {
      const ids = hidden[key] ?? []
      return {
        hidden: { ...hidden, [key]: ids.includes(index) ? ids.filter((i) => i !== index) : [...ids, index] },
      }
    }),
  reset: (key) => set(({ hidden }) => ({ hidden: { ...hidden, [key]: [] } })),
}))
