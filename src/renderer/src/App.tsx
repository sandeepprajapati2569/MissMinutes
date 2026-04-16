import React, { useEffect, useCallback, useState, useRef } from 'react'
import Character from './components/Character'
import SpeechBubble from './components/SpeechBubble'
import InputBar from './components/InputBar'
import { CHARACTER_SIZE } from '../../shared/constants'
import { useAppStore } from './stores/appStore'
import { useWindowDrag } from './hooks/useWindowDrag'
import { useConversation } from './hooks/useConversation'
import { useVoiceRecognition } from './hooks/useVoiceRecognition'
import type { CharacterState, Emotion } from '../../shared/types'

export default function App(): React.JSX.Element {
  const {
    characterState,
    emotion,
    setCharacterState,
    setEmotion,
    isInputVisible,
    toggleInput,
    isSpeechBubbleVisible,
    isVoiceActive,
    interimTranscript,
    voiceLevel
  } = useAppStore()

  const { onDragStart, onDrag, onDragEnd } = useWindowDrag()
  const { sendMessage, sendVoice, currentResponse, isBusy } = useConversation()

  // Always-on voice recognition - only pause during thinking/talking
  // Add a short delay after talking ends to prevent mic picking up fading TTS audio
  const isIdleOrListening = characterState === 'idle' || characterState === 'listening'
  const [voiceEnabled, setVoiceEnabled] = useState(isIdleOrListening)
  const voiceDelayRef = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    if (voiceDelayRef.current) clearTimeout(voiceDelayRef.current)
    if (isIdleOrListening) {
      // Delay re-enabling mic by 1500ms after TTS finishes to avoid feedback
      // (room echo of her own voice was triggering false transcriptions)
      voiceDelayRef.current = setTimeout(() => setVoiceEnabled(true), 1500)
    } else {
      setVoiceEnabled(false)
    }
    return () => { if (voiceDelayRef.current) clearTimeout(voiceDelayRef.current) }
  }, [isIdleOrListening])
  const handleVoiceAudio = useCallback(
    (audioBuffer: ArrayBuffer) => {
      sendVoice(audioBuffer)
    },
    [sendVoice]
  )
  useVoiceRecognition({ onAudioCaptured: handleVoiceAudio, enabled: voiceEnabled })

  // When user starts/stops speaking, update character state locally
  useEffect(() => {
    if (isVoiceActive && voiceEnabled) {
      setCharacterState('listening')
    } else if (!isVoiceActive && characterState === 'listening') {
      // Only reset to idle if we're still in listening (not if main process took over)
      setCharacterState('idle')
    }
  }, [isVoiceActive, voiceEnabled, characterState, setCharacterState])

  // Listen for state changes from main process (single source of truth)
  useEffect(() => {
    if (!window.api) return // not in Electron
    const cleanupState = window.api.onCharacterState((state: string) => {
      setCharacterState(state as CharacterState)
    })
    const cleanupEmotion = window.api.onEmotion((em: string) => {
      setEmotion(em as Emotion)
    })
    return () => {
      cleanupState()
      cleanupEmotion()
    }
  }, [setCharacterState, setEmotion])

  // Show greeting on first load
  useEffect(() => {
    const timer = setTimeout(() => {
      sendMessage('Hello! I just started up, please greet me!')
    }, 1500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleDoubleClick = useCallback(() => {
    toggleInput()
  }, [toggleInput])

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        background: 'transparent',
        overflow: 'hidden',
        userSelect: 'none',
        paddingBottom: 10
      }}
    >
      {/* Speech bubble - show response OR live transcript */}
      <div
        // style={{ width: '100%', display: 'flex', justifyContent: 'center', flexShrink: 0 }}
      >
        {/* {isVoiceActive && interimTranscript ? (
          <SpeechBubble text={interimTranscript} isVisible={true} typingSpeed={0} />
        ) : (
          <SpeechBubble text={currentResponse} isVisible={isSpeechBubbleVisible} />
        )} */}
      </div>

      {/* Character */}
      {/* <div onDoubleClick={handleDoubleClick} style={{ cursor: 'grab', flexShrink: 1, minHeight: 0 }}> */}
        <Character
          state={characterState}
          emotion={emotion}
          size={CHARACTER_SIZE}
          voiceLevel={voiceLevel}
          onDragStart={onDragStart}
          onDrag={onDrag}
          onDragEnd={onDragEnd}
        />
      {/* </div> */}

      {/* Text input (fallback) - double-click character to toggle */}
      <InputBar isVisible={isInputVisible} onSend={sendMessage} disabled={isBusy} />
    </div>
  )
}
