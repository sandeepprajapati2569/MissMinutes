import { ElectronAPI } from '@electron-toolkit/preload'

interface MissMinutesAPI {
  dragWindow: (deltaX: number, deltaY: number) => void
  sendMessage: (message: string) => Promise<{ text: string; emotion: string }>
  sendVoice: (audioBuffer: ArrayBuffer) => Promise<{ text: string; emotion: string }>
  onCharacterState: (callback: (state: string) => void) => () => void
  onEmotion: (callback: (emotion: string) => void) => () => void
  onViseme: (callback: (visemeId: number) => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: MissMinutesAPI
  }
}
