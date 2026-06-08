import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'

const CONFIG_PATH = join(process.cwd(), 'data', 'config.json')

interface AppConfig {
  openrouterKey?: string
}

export function readConfig(): AppConfig {
  if (!existsSync(CONFIG_PATH)) return {}
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf-8')) as AppConfig
  } catch {
    return {}
  }
}

export function writeConfig(updates: Partial<AppConfig>): void {
  const current = readConfig()
  writeFileSync(CONFIG_PATH, JSON.stringify({ ...current, ...updates }, null, 2))
}

export function getApiKey(): string | undefined {
  return readConfig().openrouterKey || process.env.OPENROUTER_API_KEY
}
