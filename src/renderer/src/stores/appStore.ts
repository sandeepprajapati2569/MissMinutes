import { create } from 'zustand'
import type { CharacterState, Emotion, ConversationMessage } from '../../../shared/types'

interface AppStore {
  // Character
  characterState: CharacterState
  emotion: Emotion
  setCharacterState: (state: CharacterState) => void
  setEmotion: (emotion: Emotion) => void

  // Conversation
  messages: ConversationMessage[]
  currentResponse: string
  isInputVisible: boolean
  isBusy: boolean // dedicated flag - NOT derived from characterState
  addMessage: (message: ConversationMessage) => void
  setCurrentResponse: (text: string) => void
  toggleInput: () => void
  setInputVisible: (visible: boolean) => void
  setBusy: (busy: boolean) => void

  // Voice (always-on listening)
  isVoiceActive: boolean // true when user is actively speaking
  interimTranscript: string // live transcript while speaking
  voiceLevel: number // 0-1 audio energy level for animations
  setVoiceActive: (active: boolean) => void
  setInterimTranscript: (text: string) => void
  setVoiceLevel: (level: number) => void

  // UI
  isSpeechBubbleVisible: boolean
  setSpeechBubbleVisible: (visible: boolean) => void
}

export const useAppStore = create<AppStore>((set) => ({
  // Character
  characterState: 'idle',
  emotion: 'happy',
  setCharacterState: (characterState) => set({ characterState }),
  setEmotion: (emotion) => set({ emotion }),

  // Conversation
  messages: [],
  currentResponse: '',
  isInputVisible: false,
  isBusy: false,
  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages.slice(-49), message]
    })),
  setCurrentResponse: (currentResponse) => set({ currentResponse }),
  toggleInput: () => set((state) => ({ isInputVisible: !state.isInputVisible })),
  setInputVisible: (isInputVisible) => set({ isInputVisible }),
  setBusy: (isBusy) => set({ isBusy }),

  // Voice
  isVoiceActive: false,
  interimTranscript: '',
  voiceLevel: 0,
  setVoiceActive: (isVoiceActive) => set({ isVoiceActive }),
  setInterimTranscript: (interimTranscript) => set({ interimTranscript }),
  setVoiceLevel: (voiceLevel) => set({ voiceLevel }),

  // UI
  isSpeechBubbleVisible: false,
  setSpeechBubbleVisible: (isSpeechBubbleVisible) => set({ isSpeechBubbleVisible })
}))
