import { useEffect, useRef } from 'react'
import { useAppStore } from '../stores/appStore'

/**
 * Always-on voice recognition using getUserMedia + MediaRecorder + Whisper.
 *
 * The Web Speech API (SpeechRecognition) doesn't work in Electron because
 * Chromium can't reach Google's speech servers. Instead, we:
 * 1. Capture mic audio via getUserMedia
 * 2. Monitor volume with AnalyserNode for voice activity detection
 * 3. Record with MediaRecorder while user speaks
 * 4. On silence, send audio buffer to main process for Whisper transcription
 */

interface UseVoiceRecognitionOptions {
  onAudioCaptured: (audioBuffer: ArrayBuffer) => void
  enabled: boolean
}

const SPEECH_THRESHOLD = 0.05 // RMS above this = speaking (higher to reject echoes)
const SILENCE_THRESHOLD = 0.025 // RMS below this = silence
const SILENCE_DURATION = 700 // ms of silence before finalizing (snappier)
const MIN_SPEECH_DURATION = 600 // ignore speech shorter than this (noise)

export function useVoiceRecognition({ onAudioCaptured, enabled }: UseVoiceRecognitionOptions): void {
  const onAudioRef = useRef(onAudioCaptured)
  onAudioRef.current = onAudioCaptured

  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  const { setVoiceActive, setInterimTranscript, setVoiceLevel } = useAppStore()

  // All mutable state in a single ref to avoid stale closures
  const stateRef = useRef({
    stream: null as MediaStream | null,
    audioCtx: null as AudioContext | null,
    analyser: null as AnalyserNode | null,
    recorder: null as MediaRecorder | null,
    raf: 0,
    isSpeaking: false,
    silenceTimer: null as ReturnType<typeof setTimeout> | null,
    speechStartTime: 0,
    chunks: [] as Blob[]
  })

  useEffect(() => {
    if (!enabled) {
      // Cleanup everything
      const s = stateRef.current
      if (s.raf) cancelAnimationFrame(s.raf)
      if (s.silenceTimer) clearTimeout(s.silenceTimer)
      if (s.recorder && s.recorder.state === 'recording') {
        try { s.recorder.stop() } catch { /* ok */ }
      }
      if (s.stream) {
        s.stream.getTracks().forEach((t) => t.stop())
        s.stream = null
      }
      if (s.audioCtx) {
        s.audioCtx.close().catch(() => {})
        s.audioCtx = null
      }
      s.analyser = null
      s.recorder = null
      s.isSpeaking = false
      s.chunks = []
      setVoiceActive(false)
      setVoiceLevel(0)
      setInterimTranscript('')
      return
    }

    let cancelled = false

    async function startMic(): Promise<void> {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        const s = stateRef.current
        s.stream = stream

        // Audio analysis for VAD
        const audioCtx = new AudioContext()
        s.audioCtx = audioCtx
        const source = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 512
        analyser.smoothingTimeConstant = 0.3
        source.connect(analyser)
        s.analyser = analyser

        // MediaRecorder for capturing audio
        const recorder = new MediaRecorder(stream, {
          mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm'
        })
        s.recorder = recorder

        recorder.ondataavailable = (e): void => {
          if (e.data.size > 0) s.chunks.push(e.data)
        }

        recorder.onstop = (): void => {
          const chunks = s.chunks
          s.chunks = []
          if (chunks.length === 0) return

          const blob = new Blob(chunks, { type: 'audio/webm' })
          // Only send if reasonably sized (not just noise)
          if (blob.size > 2000) {
            blob.arrayBuffer().then((buffer) => {
              if (enabledRef.current) {
                console.log('[Voice] Sending audio for transcription, size:', blob.size)
                onAudioRef.current(buffer)
              }
            })
          } else {
            console.log('[Voice] Audio too short, discarding:', blob.size)
          }
        }

        // Volume monitoring loop
        const dataArray = new Uint8Array(analyser.fftSize)

        function checkVolume(): void {
          if (cancelled || !s.analyser) return

          s.analyser.getByteTimeDomainData(dataArray)

          // Calculate RMS volume
          let sum = 0
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128
            sum += v * v
          }
          const rms = Math.sqrt(sum / dataArray.length)

          // Update voice level for character animation
          if (s.isSpeaking) {
            setVoiceLevel(Math.min(1, rms * 8))
          }

          if (rms > SPEECH_THRESHOLD && !s.isSpeaking) {
            // Speech started
            s.isSpeaking = true
            s.speechStartTime = Date.now()
            setVoiceActive(true)
            setInterimTranscript('Listening...')

            // Clear silence timer
            if (s.silenceTimer) {
              clearTimeout(s.silenceTimer)
              s.silenceTimer = null
            }

            // Start recording
            if (s.recorder && s.recorder.state === 'inactive') {
              s.chunks = []
              try {
                s.recorder.start(100) // collect data every 100ms
              } catch (err) {
                console.warn('[Voice] Recorder start failed:', err)
              }
            }
          } else if (rms < SILENCE_THRESHOLD && s.isSpeaking) {
            // Silence detected — start countdown
            if (!s.silenceTimer) {
              s.silenceTimer = setTimeout(() => {
                const speechDuration = Date.now() - s.speechStartTime
                s.isSpeaking = false
                s.silenceTimer = null
                setVoiceActive(false)
                setVoiceLevel(0)
                setInterimTranscript('')

                if (
                  speechDuration >= MIN_SPEECH_DURATION &&
                  s.recorder &&
                  s.recorder.state === 'recording'
                ) {
                  // Good speech — stop recording to trigger onstop → send audio
                  console.log('[Voice] Speech ended after', speechDuration, 'ms — sending to Whisper')
                  s.recorder.stop()
                } else if (s.recorder && s.recorder.state === 'recording') {
                  // Too short — discard
                  console.log('[Voice] Speech too short (' + speechDuration + 'ms), discarding')
                  s.recorder.stop()
                  s.chunks = [] // clear before onstop fires
                }
              }, SILENCE_DURATION)
            }
          } else if (rms > SPEECH_THRESHOLD && s.isSpeaking && s.silenceTimer) {
            // Speech resumed — cancel silence timer
            clearTimeout(s.silenceTimer)
            s.silenceTimer = null
          }

          s.raf = requestAnimationFrame(checkVolume)
        }

        s.raf = requestAnimationFrame(checkVolume)
        console.log('[Voice] Microphone active — always listening (Whisper mode)')
      } catch (err) {
        console.error('[Voice] getUserMedia failed:', err)
      }
    }

    startMic()

    return (): void => {
      cancelled = true
      const s = stateRef.current
      if (s.raf) cancelAnimationFrame(s.raf)
      if (s.silenceTimer) clearTimeout(s.silenceTimer)
      if (s.recorder && s.recorder.state === 'recording') {
        try { s.recorder.stop() } catch { /* ok */ }
      }
      if (s.stream) {
        s.stream.getTracks().forEach((t) => t.stop())
        s.stream = null
      }
      if (s.audioCtx) {
        s.audioCtx.close().catch(() => {})
        s.audioCtx = null
      }
      s.analyser = null
      s.recorder = null
      s.isSpeaking = false
      s.chunks = []
    }
  }, [enabled, setVoiceActive, setVoiceLevel, setInterimTranscript])
}
