export type CharacterState = 'idle' | 'listening' | 'thinking' | 'talking'

export type Emotion = 'neutral' | 'happy' | 'surprised' | 'concerned' | 'excited' | 'proud'

export interface VisemeEvent {
  visemeId: number // 0-14 (silence to various mouth shapes)
  timestamp: number // ms from audio start
  duration: number // ms for this viseme
}

export interface ConversationMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  emotion?: Emotion
}

export interface ToolCall {
  name: string
  input: Record<string, unknown>
}

export interface ToolResult {
  name: string
  output: string
  success: boolean
}

export interface AppSettings {
  pushToTalkKey: string
  characterSize: number // 0.5 - 2.0 scale
  alwaysOnTop: boolean
  startOnLogin: boolean
  ttsProvider: 'elevenlabs' | 'macos'
  volume: number // 0 - 1
  proactiveTips: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  pushToTalkKey: 'CommandOrControl+Shift+Space',
  characterSize: 1.0,
  alwaysOnTop: true,
  startOnLogin: false,
  ttsProvider: 'macos',
  volume: 0.8,
  proactiveTips: false
}
