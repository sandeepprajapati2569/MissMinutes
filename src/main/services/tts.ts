import { exec, spawn } from 'child_process'
import { promisify } from 'util'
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
    // Request MP3 (default) and stream it directly into afplay via stdin
    // `-` tells afplay to read from stdin. No temp file = lower latency.
    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice: 'nova',
      input: cleanText,
      speed: 1.15,
      response_format: 'mp3'
    })

    const audioBuffer = Buffer.from(await response.arrayBuffer())

    await new Promise<void>((resolve, reject) => {
      const afplay = spawn('afplay', ['-'], { stdio: ['pipe', 'ignore', 'ignore'] })
      afplay.on('error', reject)
      afplay.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`afplay exit ${code}`))))
      afplay.stdin.end(audioBuffer)
    })
  } catch (error) {
    console.error('OpenAI TTS failed, falling back to macOS say:', error)
    const sanitizedText = cleanText.replace(/'/g, "'\\''")
    try {
      await execAsync(`say -v Samantha -r 200 '${sanitizedText}'`)
    } catch {
      console.error('TTS fallback also failed')
    }
  }
}

export async function speakAsync(text: string): Promise<{ process: ReturnType<typeof exec> }> {
  // Simple fallback used rarely — kept for API compatibility
  const cleanText = text
    .replace(/\[emotion:\w+\]\s*/g, '')
    .replace(/["`$\\]/g, '')
    .trim()
  const sanitizedText = (cleanText || 'hello').replace(/'/g, "'\\''")
  const child = exec(`say -v Samantha -r 200 '${sanitizedText}'`)
  return { process: child }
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
