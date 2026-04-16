import { exec } from 'child_process'
import { promisify } from 'util'
import { readFile, unlink, stat } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'

const execAsync = promisify(exec)

// Cache for the latest screenshot
let latestScreenshot: string | null = null
let lastCaptureTime = 0
let screenshotPermissionDenied = false

export async function captureScreen(): Promise<string> {
  if (screenshotPermissionDenied) {
    throw new Error('Screen Recording permission not granted. Go to System Settings > Privacy & Security > Screen Recording and enable it for Electron/Miss Minutes.')
  }

  const tmpPath = join(tmpdir(), `mm_screenshot_${Date.now()}.png`)

  try {
    await execAsync(`screencapture -x -t png "${tmpPath}"`, { timeout: 5000 })

    // Verify the file was actually created and has content
    const fileInfo = await stat(tmpPath).catch(() => null)
    if (!fileInfo || fileInfo.size < 100) {
      screenshotPermissionDenied = true
      await unlink(tmpPath).catch(() => {})
      throw new Error('Screen Recording permission not granted')
    }

    const imageBuffer = await readFile(tmpPath)
    const base64 = imageBuffer.toString('base64')
    await unlink(tmpPath).catch(() => {})

    latestScreenshot = base64
    lastCaptureTime = Date.now()
    return base64
  } catch (error) {
    await unlink(tmpPath).catch(() => {})
    if (
      error instanceof Error &&
      (error.message.includes('could not create image') ||
        error.message.includes('permission'))
    ) {
      screenshotPermissionDenied = true
    }
    throw error
  }
}

export async function captureScreenJpeg(): Promise<string> {
  if (screenshotPermissionDenied) {
    throw new Error('Screen Recording permission not granted')
  }

  const tmpPath = join(tmpdir(), `mm_screenshot_${Date.now()}.jpg`)

  try {
    await execAsync(`screencapture -x -t jpg "${tmpPath}"`, { timeout: 5000 })

    const fileInfo = await stat(tmpPath).catch(() => null)
    if (!fileInfo || fileInfo.size < 100) {
      screenshotPermissionDenied = true
      await unlink(tmpPath).catch(() => {})
      throw new Error('Screen Recording permission not granted')
    }

    const imageBuffer = await readFile(tmpPath)
    const base64 = imageBuffer.toString('base64')
    await unlink(tmpPath).catch(() => {})

    latestScreenshot = base64
    lastCaptureTime = Date.now()
    return base64
  } catch (error) {
    await unlink(tmpPath).catch(() => {})
    if (
      error instanceof Error &&
      (error.message.includes('could not create image') ||
        error.message.includes('permission'))
    ) {
      screenshotPermissionDenied = true
    }
    throw error
  }
}

export async function captureRegion(
  x: number,
  y: number,
  width: number,
  height: number
): Promise<string> {
  const tmpPath = join(tmpdir(), `mm_region_${Date.now()}.png`)

  try {
    await execAsync(
      `screencapture -x -t png -R${Math.round(x)},${Math.round(y)},${Math.round(width)},${Math.round(height)} "${tmpPath}"`
    )
    const imageBuffer = await readFile(tmpPath)
    const base64 = imageBuffer.toString('base64')
    await unlink(tmpPath).catch(() => {})
    return base64
  } catch (error) {
    await unlink(tmpPath).catch(() => {})
    throw error
  }
}

export function getLatestScreenshot(): string | null {
  return latestScreenshot
}

export function getLastCaptureTime(): number {
  return lastCaptureTime
}

export async function getFreshScreenshot(): Promise<string> {
  if (latestScreenshot && Date.now() - lastCaptureTime < 2000) {
    return latestScreenshot
  }
  return captureScreenJpeg()
}

export function resetScreenshotPermission(): void {
  screenshotPermissionDenied = false
}

export function hasScreenshotPermission(): boolean {
  return !screenshotPermissionDenied
}
