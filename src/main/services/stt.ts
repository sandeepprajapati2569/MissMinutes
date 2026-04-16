import { exec } from 'child_process'
import { promisify } from 'util'
import { writeFile, readFile, unlink } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'

const execAsync = promisify(exec)

// Lazy-loaded Transformers.js pipeline
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localPipeline: any = null
let pipelineLoading: Promise<void> | null = null
let whisperApiFailed = false // Cache 403 result to skip retrying

async function getLocalPipeline(): Promise<typeof localPipeline> {
  if (localPipeline) return localPipeline

  if (!pipelineLoading) {
    pipelineLoading = (async () => {
      console.log('[STT] Loading local Whisper model (first time may download ~40MB)...')
      // Dynamic import for ESM module
      const { pipeline } = await import('@xenova/transformers')
      localPipeline = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
        // Cache models in the app data directory
        cache_dir: join(tmpdir(), 'miss-minutes-models')
      })
      console.log('[STT] Local Whisper model ready')
    })()
  }

  await pipelineLoading
  return localPipeline
}

/**
 * Convert webm/any audio to 16kHz mono WAV using ffmpeg.
 */
async function convertToWav(inputPath: string): Promise<string> {
  const outputPath = inputPath.replace(/\.[^.]+$/, '.wav')
  await execAsync(
    `ffmpeg -y -i "${inputPath}" -ar 16000 -ac 1 -f wav "${outputPath}"`,
    { timeout: 10000 }
  )
  return outputPath
}

/**
 * Transcribe audio buffer using local Whisper model (no API key needed).
 */
async function transcribeLocal(audioBuffer: Buffer): Promise<string> {
  const tmpWebm = join(tmpdir(), `mm_voice_${Date.now()}.webm`)
  let tmpWav = ''

  try {
    // Save audio to temp file
    await writeFile(tmpWebm, audioBuffer)

    // Convert to WAV (Whisper needs 16kHz mono)
    tmpWav = await convertToWav(tmpWebm)

    // Read WAV file as Float32Array
    const wavBuffer = await readFile(tmpWav)

    // Skip WAV header (44 bytes) and convert PCM16 to Float32
    const pcm16 = new Int16Array(wavBuffer.buffer, wavBuffer.byteOffset + 44)
    const float32 = new Float32Array(pcm16.length)
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768.0
    }

    // Run local Whisper
    const transcriber = await getLocalPipeline()
    const result = await transcriber(float32, {
      chunk_length_s: 30,
      stride_length_s: 5
    })

    return (result.text || '').trim()
  } finally {
    await unlink(tmpWebm).catch(() => {})
    if (tmpWav) await unlink(tmpWav).catch(() => {})
  }
}

/**
 * Try OpenAI Whisper API first, fall back to local Whisper.
 */
export async function transcribeAudio(audioBuffer: Buffer): Promise<string> {
  // Try OpenAI API first (faster if available)
  if (!whisperApiFailed) {
    try {
      const OpenAI = (await import('openai')).default
      const apiKey = process.env.OPENAI_API_KEY
      if (apiKey) {
        const client = new OpenAI({ apiKey })
        const tmpPath = join(tmpdir(), `mm_voice_${Date.now()}.webm`)
        await writeFile(tmpPath, audioBuffer)

        const { createReadStream } = await import('fs')
        const transcription = await client.audio.transcriptions.create({
          model: 'whisper-1',
          file: createReadStream(tmpPath) as unknown as File,
          language: 'en'
        })
        await unlink(tmpPath).catch(() => {})

        if (transcription.text.trim()) {
          console.log('[STT] Transcribed via OpenAI Whisper')
          return transcription.text.trim()
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('403') || msg.includes('access')) {
        whisperApiFailed = true
        console.log('[STT] Whisper API not available on this project, using local model from now on')
      } else {
        console.warn('[STT] OpenAI Whisper failed:', msg)
      }
    }
  }

  // Fall back to local Whisper
  console.log('[STT] Using local Whisper transcription...')
  return transcribeLocal(audioBuffer)
}
