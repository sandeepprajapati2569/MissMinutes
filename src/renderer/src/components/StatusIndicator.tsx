import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { CharacterState } from '../../../shared/types'

interface StatusIndicatorProps {
  state: CharacterState
  isVoiceActive?: boolean
  interimTranscript?: string
}

const stateLabels: Record<CharacterState, string> = {
  idle: '',
  listening: 'Listening...',
  thinking: 'Thinking...',
  talking: 'Speaking...'
}

const stateColors: Record<CharacterState, string> = {
  idle: 'transparent',
  listening: '#4FC3F7',
  thinking: '#FFB74D',
  talking: '#81C784'
}

export default function StatusIndicator({
  state,
  isVoiceActive,
  interimTranscript
}: StatusIndicatorProps): React.JSX.Element | null {
  const label = isVoiceActive && interimTranscript
    ? interimTranscript.length > 30
      ? '...' + interimTranscript.slice(-30)
      : interimTranscript
    : stateLabels[state]

  const color = stateColors[state]

  if (!label) return null

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={state}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 10px',
          borderRadius: 12,
          background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(10px)',
          fontSize: 11,
          color: '#fff',
          fontFamily: "'SF Pro Rounded', -apple-system, sans-serif",
          fontWeight: 500,
          maxWidth: 300,
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis'
        }}
      >
        <motion.div
          animate={{ scale: [1, 1.3, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 1, repeat: Infinity }}
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: color,
            flexShrink: 0
          }}
        />
        {label}
      </motion.div>
    </AnimatePresence>
  )
}
