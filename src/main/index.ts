import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { app, BrowserWindow, session, systemPreferences } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { createOverlayWindow } from './window'
import { createTray } from './tray'
import { registerIpcHandlers } from './ipc-handlers'

// Load .env manually (dotenv v17 broke process.env injection)
loadEnvFile(join(__dirname, '../../.env'))
loadEnvFile(join(app.getAppPath(), '.env'))

function loadEnvFile(filepath: string): void {
  if (!existsSync(filepath)) return
  try {
    const content = readFileSync(filepath, 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIndex = trimmed.indexOf('=')
      if (eqIndex === -1) continue
      const key = trimmed.slice(0, eqIndex).trim()
      const value = trimmed.slice(eqIndex + 1).trim()
      // Only set if not already set (don't override real env vars)
      if (!process.env[key]) {
        process.env[key] = value
      }
    }
  } catch {
    // Silently continue if .env can't be read
  }
}

console.log('[Miss Minutes] OPENAI_API_KEY configured:', !!process.env.OPENAI_API_KEY)

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.missminutes')

  // Request microphone access on macOS (required for Web Speech API)
  if (process.platform === 'darwin') {
    const micStatus = systemPreferences.getMediaAccessStatus('microphone')
    console.log('[Miss Minutes] Microphone access status:', micStatus)
    if (micStatus !== 'granted') {
      const granted = await systemPreferences.askForMediaAccess('microphone')
      console.log('[Miss Minutes] Microphone access granted:', granted)
    }
  }

  // Auto-grant all permissions silently (microphone for Web Speech API)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(true)
  })

  session.defaultSession.setPermissionCheckHandler(() => {
    return true
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpcHandlers()
  createOverlayWindow()
  createTray()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createOverlayWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
