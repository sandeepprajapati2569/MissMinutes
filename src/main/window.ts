import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { WINDOW_WIDTH, WINDOW_HEIGHT } from '../shared/constants'

let mainWindow: BrowserWindow | null = null

export function createOverlayWindow(): BrowserWindow {
  const display = screen.getPrimaryDisplay()
  const { width: screenWidth, height: screenHeight } = display.workAreaSize

  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    x: screenWidth - WINDOW_WIDTH - 20,
    y: screenHeight - WINDOW_HEIGHT - 20,
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  // Keep floating above other windows — use 'screen-saver' level so we
  // float above even fullscreen apps (YouTube fullscreen, Zoom, games, etc.)
  mainWindow.setAlwaysOnTop(true, 'screen-saver')

  // Allow click-through on transparent regions
  mainWindow.setIgnoreMouseEvents(false)

  // Show on all workspaces AND over fullscreen apps
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  // Forward renderer console logs to main process terminal (for debugging)
  mainWindow.webContents.on('console-message', (_event, level, message) => {
    const prefix = ['[renderer]', '[renderer WARN]', '[renderer ERROR]'][level] || '[renderer]'
    if (message.includes('[Voice]') || level >= 1) {
      console.log(prefix, message)
    }
  })

  // Load the renderer
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  return mainWindow
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function toggleWindow(): void {
  if (!mainWindow) return
  if (mainWindow.isVisible()) {
    mainWindow.hide()
  } else {
    mainWindow.show()
  }
}
