import { useCallback, useRef } from 'react'
import { useAppStore } from '../stores/appStore'
import type { Emotion } from '../../../shared/types'

export function useConversation(): {
  sendMessage: (text: string) => Promise<void>
  sendVoice: (audioBuffer: ArrayBuffer) => Promise<void>
  currentResponse: string
  isBusy: boolean
} {
  const {
    isBusy,
    setBusy,
    setEmotion,
    addMessage,
    currentResponse,
    setCurrentResponse,
    setSpeechBubbleVisible
  } = useAppStore()

  const busyRef = useRef(false)

  const handleResponse = useCallback(
    (response: { text: string; emotion?: string }, userText: string) => {
      const emotionMatch = response.text.match(/\[emotion:(\w+)\]/)
      const emotion = (emotionMatch?.[1] || response.emotion || 'neutral') as Emotion
      const cleanText = response.text.replace(/\[emotion:\w+\]\s*/g, '')

      setEmotion(emotion)
      setCurrentResponse(cleanText)
      setSpeechBubbleVisible(true)

      addMessage({ role: 'user', content: userText, timestamp: Date.now() })
      addMessage({ role: 'assistant', content: cleanText, timestamp: Date.now(), emotion })

      const readingTime = Math.max(2000, Math.min(cleanText.length * 40, 10000))
      setTimeout(() => setSpeechBubbleVisible(false), readingTime)
    },
    [addMessage, setEmotion, setCurrentResponse, setSpeechBubbleVisible]
  )

  const sendMessage = useCallback(
    async (text: string) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      setSpeechBubbleVisible(false)

      try {
        if (!window.api?.sendMessage) {
          throw new Error('Not running in Electron')
        }
        // Show thinking indicator while waiting
        setCurrentResponse('Thinkin\'...')
        setSpeechBubbleVisible(true)
        const response = await window.api.sendMessage(text)
        handleResponse(response, text)
      } catch (error) {
        console.error('Conversation error:', error)
        setCurrentResponse("Oh my, my gears got a little stuck! Could you try that again, sugar?")
        setSpeechBubbleVisible(true)
        setTimeout(() => setSpeechBubbleVisible(false), 4000)
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [handleResponse, setBusy, setCurrentResponse, setSpeechBubbleVisible]
  )

  const sendVoice = useCallback(
    async (audioBuffer: ArrayBuffer) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      setSpeechBubbleVisible(false)

      try {
        if (!window.api?.sendVoice) {
          throw new Error('Not running in Electron')
        }
        const response = await window.api.sendVoice(audioBuffer) as { text: string; emotion?: string; transcription?: string }
        // Empty text = main process discarded it as hallucination/silence
        if (!response.text || !response.transcription) {
          return
        }
        const userText = response.transcription
        handleResponse(response, userText)
      } catch (error) {
        console.error('Voice error:', error)
        setCurrentResponse("I couldn't hear you, sugar. Try again?")
        setSpeechBubbleVisible(true)
        setTimeout(() => setSpeechBubbleVisible(false), 4000)
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [handleResponse, setBusy, setCurrentResponse, setSpeechBubbleVisible]
  )

  return { sendMessage, sendVoice, currentResponse, isBusy }
}
