import { Tray, Menu, nativeImage, app } from 'electron'
import { toggleWindow } from './window'

let tray: Tray | null = null

export function createTray(): Tray {
  // Create a simple clock icon for the tray (16x16 template image)
  const icon = createClockIcon()
  tray = new Tray(icon)
  tray.setToolTip('Miss Minutes')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show / Hide',
      click: (): void => toggleWindow()
    },
    { type: 'separator' },
    {
      label: 'Quit Miss Minutes',
      click: (): void => app.quit()
    }
  ])

  tray.setContextMenu(contextMenu)

  // Click tray icon to toggle visibility
  tray.on('click', () => toggleWindow())

  return tray
}

function createClockIcon(): Electron.NativeImage {
  // Create a 32x32 clock icon as a template image for macOS menu bar
  const size = 32
  const canvas = Buffer.alloc(size * size * 4) // RGBA

  const cx = size / 2
  const cy = size / 2
  const radius = 13

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)

      // Clock circle outline
      if (dist >= radius - 1.5 && dist <= radius + 1.5) {
        canvas[idx] = 0 // R
        canvas[idx + 1] = 0 // G
        canvas[idx + 2] = 0 // B
        canvas[idx + 3] = 255 // A
      }
      // Hour hand (pointing to 10 o'clock)
      else if (dist < radius - 1.5) {
        const hourAngle = (10 / 12) * Math.PI * 2 - Math.PI / 2
        const hourLen = 7
        const hx = cx + Math.cos(hourAngle) * hourLen
        const hy = cy + Math.sin(hourAngle) * hourLen
        const distToHour = distToLine(x, y, cx, cy, hx, hy)

        // Minute hand (pointing to 2 o'clock)
        const minAngle = (10 / 60) * Math.PI * 2 - Math.PI / 2
        const minLen = 10
        const mx = cx + Math.cos(minAngle) * minLen
        const my = cy + Math.sin(minAngle) * minLen
        const distToMin = distToLine(x, y, cx, cy, mx, my)

        if ((distToHour < 1.5 && isOnSegment(x, y, cx, cy, hx, hy)) ||
            (distToMin < 1.2 && isOnSegment(x, y, cx, cy, mx, my))) {
          canvas[idx] = 0
          canvas[idx + 1] = 0
          canvas[idx + 2] = 0
          canvas[idx + 3] = 255
        }
        // Center dot
        else if (dist < 2) {
          canvas[idx] = 0
          canvas[idx + 1] = 0
          canvas[idx + 2] = 0
          canvas[idx + 3] = 255
        }
      }
    }
  }

  const image = nativeImage.createFromBuffer(canvas, { width: size, height: size })
  image.setTemplateImage(true)
  return image
}

function distToLine(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): number {
  const A = px - x1
  const B = py - y1
  const C = x2 - x1
  const D = y2 - y1
  const dot = A * C + B * D
  const lenSq = C * C + D * D
  const param = lenSq !== 0 ? dot / lenSq : -1
  let xx: number, yy: number
  if (param < 0) { xx = x1; yy = y1 }
  else if (param > 1) { xx = x2; yy = y2 }
  else { xx = x1 + param * C; yy = y1 + param * D }
  return Math.sqrt((px - xx) ** 2 + (py - yy) ** 2)
}

function isOnSegment(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): boolean {
  const minX = Math.min(x1, x2) - 2
  const maxX = Math.max(x1, x2) + 2
  const minY = Math.min(y1, y2) - 2
  const maxY = Math.max(y1, y2) + 2
  return px >= minX && px <= maxX && py >= minY && py <= maxY
}
