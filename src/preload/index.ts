import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC } from '../shared/ipc-channels'

const missMinutesAPI = {
  // Window drag
  dragWindow: (deltaX: number, deltaY: number): void => {
    ipcRenderer.send(IPC.WINDOW_DRAG, deltaX, deltaY)
  },

  // Conversation
  sendMessage: (message: string): Promise<{ text: string; emotion: string }> => {
    return ipcRenderer.invoke(IPC.CONVERSATION_SEND, message)
  },

  // Voice input - send audio buffer for transcription + conversation
  sendVoice: (audioBuffer: ArrayBuffer): Promise<{ text: string; emotion: string }> => {
    return ipcRenderer.invoke(IPC.VOICE_SEND_AUDIO, Buffer.from(audioBuffer))
  },

  // Listen for character state changes from main process
  onCharacterState: (callback: (state: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: string): void => {
      callback(state)
    }
    ipcRenderer.on(IPC.CHARACTER_SET_STATE, handler)
    return () => ipcRenderer.removeListener(IPC.CHARACTER_SET_STATE, handler)
  },

  // Listen for emotion changes
  onEmotion: (callback: (emotion: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, emotion: string): void => {
      callback(emotion)
    }
    ipcRenderer.on(IPC.CHARACTER_SET_EMOTION, handler)
    return () => ipcRenderer.removeListener(IPC.CHARACTER_SET_EMOTION, handler)
  },

  // Listen for viseme events (lip sync)
  onViseme: (callback: (visemeId: number) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, visemeId: number): void => {
      callback(visemeId)
    }
    ipcRenderer.on(IPC.CHARACTER_SET_VISEME, handler)
    return () => ipcRenderer.removeListener(IPC.CHARACTER_SET_VISEME, handler)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', missMinutesAPI)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.api = missMinutesAPI
}
