import { config } from '../config/environment'
import { createClient } from '@/services/api/client'

export function workspaceClient(options: Omit<Parameters<typeof createClient>[0], 'base'> = {}) {
  return createClient({ ...options, base: config().apiBase })
}
