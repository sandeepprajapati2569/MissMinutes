import React, { useState, useCallback, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface InputBarProps {
  isVisible: boolean
  onSend: (message: string) => void
  disabled?: boolean
}

// Web Speech API types
interface SpeechRecognitionEvent {
  results: { [key: number]: { [key: number]: { transcript: string } }; length: number }
  resultIndex: number
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

declare global {
  interface Window {
    webkitSpeechRecognition: new () => SpeechRecognitionInstance
    SpeechRecognition: new () => SpeechRecognitionInstance
  }
}

export default function InputBar({
  isVisible,
  onSend,
  disabled
}: InputBarProps): React.JSX.Element {
  const [text, setText] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort()
      }
    }
  }, [])

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (text.trim() && !disabled) {
        onSend(text.trim())
        setText('')
      }
    },
    [text, onSend, disabled]
  )

  const startRecording = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      console.error('Speech recognition not supported')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = ''
      let interimTranscript = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result[0]) {
          // Check if this is a final result (has isFinal property)
          const isFinal = (result as unknown as { isFinal: boolean }).isFinal
          if (isFinal) {
            finalTranscript += result[0].transcript
          } else {
            interimTranscript += result[0].transcript
          }
        }
      }

      // Show interim text while speaking
      if (interimTranscript) {
        setText(interimTranscript)
      }

      // Auto-send when we get a final result
      if (finalTranscript.trim()) {
        setText('')
        setIsRecording(false)
        onSend(finalTranscript.trim())
      }
    }

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error)
      setIsRecording(false)
    }

    recognition.onend = () => {
      setIsRecording(false)
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsRecording(true)
  }, [onSend])

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      setIsRecording(false)
    }
  }, [])

  const handleMicClick = useCallback(() => {
    if (disabled) return
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }, [isRecording, startRecording, stopRecording, disabled])

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.form
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.2 }}
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            gap: 6,
            padding: '4px',
            width: '100%',
            maxWidth: 360,
            alignItems: 'center'
          }}
        >
          {/* Mic button */}
          <button
            type="button"
            onClick={handleMicClick}
            disabled={disabled}
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              border: 'none',
              background: isRecording
                ? 'linear-gradient(135deg, #FF3B30, #CC2D25)'
                : disabled
                  ? 'rgba(212, 135, 44, 0.3)'
                  : 'linear-gradient(135deg, #F5A623, #D4872C)',
              color: '#FFF',
              fontSize: 16,
              cursor: disabled ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              animation: isRecording ? 'pulse 1.5s infinite' : 'none'
            }}
          >
            🎤
          </button>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={isRecording ? 'Listening...' : 'Type a message...'}
            disabled={disabled || isRecording}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 20,
              border: isRecording
                ? '2px solid rgba(255, 59, 48, 0.6)'
                : '2px solid rgba(212, 135, 44, 0.4)',
              background: isRecording
                ? 'rgba(255, 240, 240, 0.9)'
                : 'rgba(255, 252, 240, 0.9)',
              fontSize: 13,
              color: '#3D1F0A',
              outline: 'none',
              fontFamily: "'SF Pro Rounded', -apple-system, sans-serif"
            }}
          />
          <button
            type="submit"
            disabled={disabled || !text.trim() || isRecording}
            style={{
              padding: '8px 14px',
              borderRadius: 20,
              border: 'none',
              background:
                disabled || !text.trim() || isRecording
                  ? 'rgba(212, 135, 44, 0.3)'
                  : 'linear-gradient(135deg, #F5A623, #D4872C)',
              color: '#FFF',
              fontSize: 13,
              fontWeight: 600,
              cursor: disabled || !text.trim() || isRecording ? 'default' : 'pointer',
              fontFamily: "'SF Pro Rounded', -apple-system, sans-serif"
            }}
          >
            Send
          </button>

          {/* Pulse animation for recording */}
          <style>{`
            @keyframes pulse {
              0% { box-shadow: 0 0 0 0 rgba(255, 59, 48, 0.5); }
              70% { box-shadow: 0 0 0 8px rgba(255, 59, 48, 0); }
              100% { box-shadow: 0 0 0 0 rgba(255, 59, 48, 0); }
            }
          `}</style>
        </motion.form>
      )}
    </AnimatePresence>
  )
}
