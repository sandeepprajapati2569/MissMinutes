import { ipcMain } from 'electron'
import { IPC } from '../shared/ipc-channels'
import { getMainWindow } from './window'
import { chat, isConfigured } from './services/claude'
import { prepareSpeech, playSpeech, stopSpeaking } from './services/tts'
import { transcribeAudio } from './services/stt'
import { getFreshScreenshot } from './services/screenshot'
import { executeTool } from './tools'
import type { Emotion, ConversationMessage } from '../shared/types'

// In-memory conversation history
const conversationHistory: ConversationMessage[] = []

function sendState(state: string): void {
  const win = getMainWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC.CHARACTER_SET_STATE, state)
  }
}

function sendEmotion(emotion: string): void {
  const win = getMainWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC.CHARACTER_SET_EMOTION, emotion)
  }
}

export function registerIpcHandlers(): void {
  // Window drag
  ipcMain.on(IPC.WINDOW_DRAG, (_event, deltaX: number, deltaY: number) => {
    const win = getMainWindow()
    if (!win) return
    const [x, y] = win.getPosition()
    win.setPosition(x + deltaX, y + deltaY)
  })

  // Main conversation handler
  ipcMain.handle(IPC.CONVERSATION_SEND, async (_event, message: string) => {
    // 1. THINKING
    sendState('thinking')

    // Safety timeout: if API hangs longer than 45s, force back to idle
    const safetyTimer = setTimeout(() => {
      console.warn('[Miss Minutes] API call safety timeout - forcing idle state')
      sendState('idle')
    }, 25000)

    try {
      let responseText: string

      console.log('[Miss Minutes] API configured:', isConfigured(), '| Message:', message.substring(0, 50))

      if (isConfigured()) {
        // Smart screenshot: only auto-capture when user mentions screen/UI
        // (the AI can still call capture_screen tool when it needs a fresh one)
        let screenshot: string | undefined
        if (needsScreenContext(message)) {
          try {
            console.log('[Miss Minutes] Screen context needed, capturing...')
            screenshot = await Promise.race([
              getFreshScreenshot(),
              new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 2500))
            ])
          } catch (err) {
            console.warn('[Miss Minutes] Screenshot failed:', err)
          }
        }

        // Call OpenAI
        console.log('[Miss Minutes] Calling OpenAI...')
        responseText = await chat(message, conversationHistory, executeTool, screenshot)
        console.log('[Miss Minutes] OpenAI responded:', responseText.substring(0, 60))
      } else {
        responseText = getFallbackResponse(message)
      }

      clearTimeout(safetyTimer)

      // Parse emotion + clean text
      const emotionMatch = responseText.match(/\[emotion:(\w+)\]/)
      const emotion = (emotionMatch?.[1] || 'happy') as Emotion
      const cleanText = responseText.replace(/\[emotion:\w+\]\s*/g, '')

      // Store conversation
      conversationHistory.push({ role: 'user', content: message, timestamp: Date.now() })
      conversationHistory.push({
        role: 'assistant',
        content: cleanText,
        timestamp: Date.now(),
        emotion
      })
      if (conversationHistory.length > 100) {
        conversationHistory.splice(0, conversationHistory.length - 100)
      }

      // 2. Pre-generate audio BEFORE animating mouth (keeps lip sync tight)
      await stopSpeaking()
      const prepared = await prepareSpeech(cleanText)

      sendState('talking')
      sendEmotion(emotion)

      // Now play audio — mouth and voice start together
      if (prepared) {
        playSpeech(prepared)
          .catch((err) => console.error('TTS play error:', err))
          .finally(() => sendState('idle'))
      } else {
        sendState('idle')
      }

      // 3. Return the text immediately (don't wait for TTS playback to finish)
      return { text: cleanText, emotion }
    } catch (error) {
      clearTimeout(safetyTimer)
      console.error('[Miss Minutes] Conversation error:', error)
      sendState('idle')

      // Show the REAL error so user can debug
      const errMsg = error instanceof Error ? error.message : String(error)
      let userFriendlyMsg: string

      if (errMsg.includes('API_KEY') || errMsg.includes('api_key') || errMsg.includes('authentication')) {
        userFriendlyMsg = `[emotion:concerned] My API key doesn't seem to be workin', sugar! Check your .env file. Error: ${errMsg}`
      } else if (errMsg.includes('credit balance') || errMsg.includes('billing') || errMsg.includes('insufficient_quota') || errMsg.includes('exceeded your current quota')) {
        userFriendlyMsg = `[emotion:concerned] Oh dear, my brain's runnin' on empty! Your OpenAI API credits are used up, sugar. Head to platform.openai.com and check your billing, then I'll be sharp as a tack again!`
      } else if (errMsg.includes('network') || errMsg.includes('ECONNREFUSED') || errMsg.includes('fetch')) {
        userFriendlyMsg = `[emotion:concerned] I can't reach the internet right now, darlin'. Check your connection! Error: ${errMsg}`
      } else if (errMsg.includes('rate') || errMsg.includes('429')) {
        userFriendlyMsg = `[emotion:neutral] Whoa, I'm tickin' too fast! Let's slow down a moment and try again, sugar.`
      } else {
        userFriendlyMsg = `[emotion:concerned] Something went wrong, sugar. Here's what happened: ${errMsg}`
      }

      return { text: userFriendlyMsg, emotion: 'concerned' as Emotion }
    }
  })

  // Stop speaking
  ipcMain.handle(IPC.VOICE_SPEAK_DONE, async () => {
    await stopSpeaking()
  })

  // Voice input - transcribe audio then run conversation
  ipcMain.handle(IPC.VOICE_SEND_AUDIO, async (_event, audioBuffer: Buffer) => {
    sendState('listening')

    try {
      // Step 1: Transcribe audio with Whisper
      console.log('[Miss Minutes] Transcribing voice input...')
      const transcribedText = await transcribeAudio(audioBuffer)
      console.log('[Miss Minutes] Transcribed:', transcribedText)

      if (!transcribedText || transcribedText === '[BLANK_AUDIO]' || isWhisperHallucination(transcribedText)) {
        console.log('[Miss Minutes] Discarding blank or hallucinated transcription')
        sendState('idle')
        return { text: '', emotion: 'neutral', transcription: '' }
      }

      // Step 2: Run through the normal conversation pipeline
      sendState('thinking')

      let responseText: string
      if (isConfigured()) {
        let screenshot: string | undefined
        if (needsScreenContext(transcribedText)) {
          try {
            screenshot = await Promise.race([
              getFreshScreenshot(),
              new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 2500))
            ])
          } catch (err) {
            console.warn('[Miss Minutes] Screenshot failed:', err)
          }
        }
        console.log('[Miss Minutes] Calling OpenAI with voice input...')
        responseText = await chat(transcribedText, conversationHistory, executeTool, screenshot)
        console.log('[Miss Minutes] OpenAI responded to voice:', responseText.substring(0, 60))
      } else {
        responseText = getFallbackResponse(transcribedText)
      }

      const emotionMatch = responseText.match(/\[emotion:(\w+)\]/)
      const emotion = (emotionMatch?.[1] || 'happy') as Emotion
      const cleanText = responseText.replace(/\[emotion:\w+\]\s*/g, '')

      conversationHistory.push({ role: 'user', content: transcribedText, timestamp: Date.now() })
      conversationHistory.push({
        role: 'assistant',
        content: cleanText,
        timestamp: Date.now(),
        emotion
      })
      if (conversationHistory.length > 100) {
        conversationHistory.splice(0, conversationHistory.length - 100)
      }

      await stopSpeaking()
      const prepared = await prepareSpeech(cleanText)

      sendState('talking')
      sendEmotion(emotion)

      if (prepared) {
        playSpeech(prepared)
          .catch((err) => console.error('TTS play error:', err))
          .finally(() => sendState('idle'))
      } else {
        sendState('idle')
      }

      return { text: cleanText, emotion, transcription: transcribedText }
    } catch (error) {
      console.error('[Miss Minutes] Voice error:', error)
      sendState('idle')
      const errMsg = error instanceof Error ? error.message : String(error)
      return {
        text: `Something went wrong with voice, sugar: ${errMsg}`,
        emotion: 'concerned',
        transcription: ''
      }
    }
  })
}

// Whisper often hallucinates when fed silence/noise. Common patterns:
// - "Thank you for watching", "Thanks for watching"
// - Repeated phrases like "very very very..."
// - "Bye.", ".", "you", single words from near-silence
// - Self-echo fragments with random grammar
function isWhisperHallucination(text: string): boolean {
  const t = text.trim().toLowerCase()
  if (t.length < 2) return true

  // Known hallucination phrases
  const hallucinations = [
    'thank you for watching',
    'thanks for watching',
    'thank you.',
    'thanks.',
    'bye.',
    'bye bye',
    'you.',
    '.',
    'mbc',
    'subtitles by',
    'the end'
  ]
  if (hallucinations.some((h) => t === h || t === h + '!')) return true

  // Repetitive hallucinations (e.g. "very very very very")
  const words = t.split(/\s+/)
  if (words.length >= 3) {
    const repeats = words.filter((w, i) => i > 0 && w === words[i - 1]).length
    if (repeats / words.length > 0.4) return true
  }

  return false
}

// Decide whether to auto-capture a screenshot. Cheap regex beats a 500ms-2s capture.
function needsScreenContext(message: string): boolean {
  const lower = message.toLowerCase()
  return /\b(screen|click|button|window|tab|page|open|close|type|scroll|see|look|show|display|what.?s (on|this|that)|here|cursor|highlight|select|press|menu|toolbar|dialog|popup|notification)\b/.test(
    lower
  )
}

// ========== FALLBACK RESPONSES (no API key) ==========
// Each category has multiple responses to avoid repetition
let fallbackIndex = 0

function getFallbackResponse(message: string): string {
  const lower = message.toLowerCase()

  // Greeting
  if (/\b(hello|hi|hey|howdy|greet|wake|morning|afternoon|evening)\b/.test(lower)) {
    return getTimeGreeting()
  }

  // Action requests
  if (/\b(open|launch|start|run|click|press|type|close|quit)\b/.test(lower)) {
    return pickOne([
      "[emotion:excited] Oh, I wish I could do that right now, sugar! I just need my AI brain connected. Pop your OPENAI_API_KEY into the .env file and I'll be openin' apps and clickin' buttons faster than you can say 'time flies'!",
      "[emotion:concerned] I'm itchin' to help with that, but my gears need fuel! Set OPENAI_API_KEY in the .env file and I'll have full control of your desktop, darlin'.",
      "[emotion:happy] That's exactly the kind of thing I was built for! Just need you to add OPENAI_API_KEY to the .env file first, and then there'll be no stoppin' me!"
    ])
  }

  // Screen / vision
  if (/\b(screen|see|look|what.*(on|at)|show|display|window)\b/.test(lower)) {
    return pickOne([
      "[emotion:neutral] I've got eyes, but they need power! Add your OPENAI_API_KEY to the .env file and I'll see everything on your screen - every button, every window, every pixel!",
      "[emotion:excited] Oh, I'd love to take a peek at your screen! Just need the OPENAI_API_KEY in the .env file and I'll be your all-seeing desktop guide!",
      "[emotion:happy] My vision's a bit blurry without my API key, sugar. Set OPENAI_API_KEY in the .env file and I'll describe everything I see!"
    ])
  }

  // System info
  if (/\b(battery|storage|disk|memory|ram|wifi|network|system|uptime|running)\b/.test(lower)) {
    return pickOne([
      "[emotion:neutral] Great question! I can check all that once you set OPENAI_API_KEY in the .env file. Battery, storage, network - I'll tick through it all for ya!",
      "[emotion:happy] Oh, I love talkin' specs and stats! Just need the API key in .env and I'll read you every system detail like it's bedtime stories.",
      "[emotion:excited] System info's one of my specialties, sugar! OPENAI_API_KEY in the .env file and we'll be diagnosticin' in no time!"
    ])
  }

  // Files
  if (/\b(find|search|file|folder|document|where|locate)\b/.test(lower)) {
    return pickOne([
      "[emotion:neutral] I can search through your whole Mac with Spotlight! Just need OPENAI_API_KEY in the .env file to get my search gears turnin'.",
      "[emotion:happy] Findin' files is right up my alley! Pop that API key into .env and I'll track down anything on this here computer.",
      "[emotion:excited] Oh, a treasure hunt! I love those! Set the OPENAI_API_KEY and I'll use Spotlight to find whatever you're lookin' for!"
    ])
  }

  // How to / help / explain
  if (/\b(how|help|explain|teach|learn|what is|what's|show me|guide)\b/.test(lower)) {
    return pickOne([
      "[emotion:happy] I'm a regular encyclopedia of Mac tips, sugar! Connect me with OPENAI_API_KEY in .env and I'll walk you through anything step by step.",
      "[emotion:excited] Oh, I just love teachin'! Set up OPENAI_API_KEY and I'll explain it all while clickin' through it right on your screen!",
      "[emotion:neutral] That's a great question! I'll give you the best answer once you add OPENAI_API_KEY to the .env file. I can even show you on screen!"
    ])
  }

  // Thanks / positive
  if (/\b(thank|thanks|awesome|great|cool|nice|love|perfect)\b/.test(lower)) {
    return pickOne([
      "[emotion:proud] Aw, shucks! You're makin' this old clock blush, sugar!",
      "[emotion:happy] Well, aren't you just the sweetest! Happy to help, darlin'!",
      "[emotion:excited] That warms my gears right up! Anythin' else I can do for ya?"
    ])
  }

  // Bye
  if (/\b(bye|goodbye|see you|later|quit|exit|stop)\b/.test(lower)) {
    return pickOne([
      "[emotion:happy] See you later, sugar! I'll be right here tickin' away whenever you need me!",
      "[emotion:neutral] Ta-ta for now, darlin'! Just double-click me whenever you want to chat again!",
      "[emotion:happy] Time flies when you're havin' fun! Come back anytime, sugar!"
    ])
  }

  // Who are you
  if (/\b(who are you|your name|what are you|about you|introduce)\b/.test(lower)) {
    return "[emotion:excited] Why, I'm Miss Minutes! Your trusty desktop assistant, inspired by that charmin' clock from the TVA. I can see your screen, click buttons, open apps, type text, and teach you all sorts of Mac tricks! Just need OPENAI_API_KEY in the .env file to unlock my full powers!"
  }

  // Default - cycle through varied responses
  return pickOne([
    "[emotion:happy] Well, sugar, that's a mighty fine question! I need my AI brain to give you a proper answer though. Add OPENAI_API_KEY to the .env file and ask me again!",
    "[emotion:neutral] Hmm, let me think on that... Actually, I think better with my API key connected! Set OPENAI_API_KEY in the .env file and I'll give you a real answer, darlin'.",
    "[emotion:excited] Ooh, I have thoughts on that! But they're all jumbled up without my OpenAI connection. OPENAI_API_KEY in .env and I'll be sharp as a tack!",
    "[emotion:happy] I'm tickin' along, but I need a bit more brainpower for that one. Set OPENAI_API_KEY in .env and I'll be the smartest little clock on your desktop!",
    "[emotion:concerned] I want to help with that so bad, sugar, but I'm runnin' on backup power here. My full self needs OPENAI_API_KEY in the .env file!"
  ])
}

function getTimeGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) {
    return pickOne([
      "[emotion:happy] Well, howdy! Rise and shine, sugar! I'm Miss Minutes, your desktop companion. I can see your screen, click things, open apps - the works! Double-click me to type a message. What can I help you with?",
      "[emotion:excited] Good mornin', darlin'! I'm Miss Minutes and I'm bright-eyed and bushy-tailed! Double-click me to chat, and once you add OPENAI_API_KEY to .env, I'll be able to control your whole desktop!"
    ])
  } else if (hour < 17) {
    return pickOne([
      "[emotion:happy] Good afternoon, sugar! I'm Miss Minutes, tickin' right along! Double-click me anytime to chat. With my API key set up, I can see your screen and do just about anything!",
      "[emotion:excited] Howdy, darlin'! Afternoon's the perfect time to get productive! I'm Miss Minutes and I'm here to help. Double-click me to get started!"
    ])
  } else {
    return pickOne([
      "[emotion:happy] Evenin'! Burnin' the midnight oil, are we? I'm Miss Minutes, your night-owl desktop buddy. Double-click me to chat!",
      "[emotion:neutral] Well, good evenin', sugar! I'm Miss Minutes. Even at this hour, I'm tickin' and ready to help. Double-click me anytime!"
    ])
  }
}

function pickOne(options: string[]): string {
  // Cycle through options so we never repeat the same one consecutively
  const idx = fallbackIndex % options.length
  fallbackIndex++
  return options[idx]
}
