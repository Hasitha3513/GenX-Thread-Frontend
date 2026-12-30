type PublicConfig = { VITE_DATA_MODE?: string; VITE_API_BASE_URL?: string; VITE_GOOGLE_CLIENT_ID?: string }
export function environment(input: PublicConfig) {
  const mode = input.VITE_DATA_MODE ?? 'demo'
  if (mode !== 'demo') throw new Error('This build has no live workspace provider. Data access is disabled.')
  return {
    mode,
    apiBase: input.VITE_API_BASE_URL?.trim() || '/api/',
    googleClientId: input.VITE_GOOGLE_CLIENT_ID?.trim() || '',
  } as const
}
export const config = () =>
  environment({
    VITE_DATA_MODE: import.meta.env.VITE_DATA_MODE,
    VITE_GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID,
    VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  })
