export const IPC = {
  // Character animation
  CHARACTER_SET_STATE: 'character:setState',
  CHARACTER_SET_VISEME: 'character:setViseme',
  CHARACTER_SET_EMOTION: 'character:setEmotion',

  // Voice
  VOICE_START_LISTENING: 'voice:startListening',
  VOICE_STOP_LISTENING: 'voice:stopListening',
  VOICE_TRANSCRIPTION: 'voice:transcription',
  VOICE_SPEAK: 'voice:speak',
  VOICE_SPEAK_DONE: 'voice:speakDone',

  // Voice input
  VOICE_SEND_AUDIO: 'voice:sendAudio',

  // Conversation
  CONVERSATION_SEND: 'conversation:send',
  CONVERSATION_RESPONSE: 'conversation:response',
  CONVERSATION_TOOL_CALL: 'conversation:toolCall',

  // Desktop actions
  DESKTOP_EXECUTE: 'desktop:execute',
  DESKTOP_SCREENSHOT: 'desktop:screenshot',

  // Window management
  WINDOW_DRAG: 'window:drag',
  WINDOW_TOGGLE: 'window:toggle',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set'
} as const
