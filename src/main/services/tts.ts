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

export async function speak(text: string): Promise<void> {
  const cleanText = text
    .replace(/\[emotion:\w+\]\s*/g, '')
    .replace(/["`$\\]/g, '')
    .trim()

  if (!cleanText) return

  try {
    const client = getTTSClient()
    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice: 'nova',
      input: cleanText,
      speed: 1.15
    })

    // Write to temp file and play
    const tempFile = join(tmpdir(), `miss-minutes-tts-${Date.now()}.mp3`)
    const buffer = Buffer.from(await response.arrayBuffer())
    await writeFile(tempFile, buffer)

    await execAsync(`afplay "${tempFile}"`)
    // Clean up temp file
    unlink(tempFile).catch(() => {})
  } catch (error) {
    console.error('OpenAI TTS failed, falling back to macOS say:', error)
    // Fallback to macOS say
    const sanitizedText = cleanText.replace(/'/g, "'\\''")
    try {
      await execAsync(`say -v Samantha -r 200 '${sanitizedText}'`)
    } catch {
      console.error('TTS fallback also failed')
    }
  }
}

export async function speakAsync(text: string): Promise<{ process: ReturnType<typeof exec> }> {
  const cleanText = text
    .replace(/\[emotion:\w+\]\s*/g, '')
    .replace(/["`$\\]/g, '')
    .trim()

  try {
    const client = getTTSClient()
    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice: 'nova',
      input: cleanText || 'hello',
      speed: 1.15
    })

    const tempFile = join(tmpdir(), `miss-minutes-tts-${Date.now()}.mp3`)
    const buffer = Buffer.from(await response.arrayBuffer())
    await writeFile(tempFile, buffer)

    const child = exec(`afplay "${tempFile}"`)
    child.on('exit', () => unlink(tempFile).catch(() => {}))
    return { process: child }
  } catch {
    // Fallback
    const sanitizedText = (cleanText || 'hello').replace(/'/g, "'\\''")
    const child = exec(`say -v Samantha -r 200 '${sanitizedText}'`)
    return { process: child }
  }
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
