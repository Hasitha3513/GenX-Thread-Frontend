import { z } from 'zod'
import { createClient } from '../../../services/api/client'
const identity = z.object({ sub: z.string().trim().min(1) })
export function googleProfile(accessToken: string, signal: AbortSignal) {
  const request = createClient({ base: 'https://openidconnect.googleapis.com/v1/', token: () => accessToken })
  return request({ path: 'userinfo', schema: identity, signal })
}
