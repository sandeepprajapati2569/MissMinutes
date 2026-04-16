import { exec } from 'child_process'
import { promisify } from 'util'
import { writeFile, unlink } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import OpenAI from 'openai'

const execAsync = promisify(exec)

let ttsClient: OpenAI | null = null

function getTTSClient(): OpenAI {
  if (!ttsClient) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('OPENAI_API_KEY not set')
    ttsClient = new OpenAI({ apiKey })
  }
  return ttsClient
}

export interface PreparedSpeech {
  tempFile: string | null // null means fallback-only (OpenAI TTS failed during prep)
  fallbackText: string // sanitized text for macOS say fallback
}

/**
 * Phase 1: Generate audio (the slow part — API call + write temp file).
 * Call this FIRST, then set the "talking" state, then call playSpeech().
 * This keeps mouth animation in sync with actual audio playback.
 */
export async function prepareSpeech(text: string): Promise<PreparedSpeech | null> {
  const cleanText = text
    .replace(/\[emotion:\w+\]\s*/g, '')
    .replace(/["`$\\]/g, '')
    .trim()

  if (!cleanText) return null

  const fallbackText = cleanText.replace(/'/g, "'\\''")

  try {
    const client = getTTSClient()
    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice: 'nova',
      input: cleanText,
      speed: 1.15,
      response_format: 'mp3'
    })

    const audioBuffer = Buffer.from(await response.arrayBuffer())
    const tempFile = join(tmpdir(), `mm-tts-${Date.now()}.mp3`)
    await writeFile(tempFile, audioBuffer)
    return { tempFile, fallbackText }
  } catch (error) {
    console.error('OpenAI TTS prep failed, will use macOS say fallback:', error)
    return { tempFile: null, fallbackText }
  }
}

/**
 * Phase 2: Play audio. Returns when playback finishes.
 * Call this AFTER setting state to "talking" so mouth syncs with voice.
 */
export async function playSpeech(prepared: PreparedSpeech): Promise<void> {
  if (prepared.tempFile) {
    try {
      await execAsync(`afplay "${prepared.tempFile}"`)
      return
    } catch (err) {
      console.error('afplay failed, using fallback:', err)
    } finally {
      unlink(prepared.tempFile).catch(() => {})
    }
  }
  // Fallback to macOS say
  try {
    await execAsync(`say -v Samantha -r 200 '${prepared.fallbackText}'`)
  } catch {
    console.error('TTS fallback also failed')
  }
}

/**
 * Convenience function — prepare + play sequentially.
 * Use prepareSpeech() + playSpeech() separately for better lip sync.
 */
export async function speak(text: string): Promise<void> {
  const prepared = await prepareSpeech(text)
  if (prepared) await playSpeech(prepared)
}

export async function getAvailableVoices(): Promise<string[]> {
  return ['nova', 'alloy', 'echo', 'fable', 'onyx', 'shimmer']
}

export async function stopSpeaking(): Promise<void> {
  try {
    await execAsync('killall afplay 2>/dev/null; killall say 2>/dev/null')
  } catch {
    // No process running
  }
}
