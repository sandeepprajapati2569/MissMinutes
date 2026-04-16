import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface SpeechBubbleProps {
  text: string
  isVisible: boolean
  typingSpeed?: number
}

export default function SpeechBubble({
  text,
  isVisible,
  typingSpeed = 30
}: SpeechBubbleProps): React.JSX.Element {
  const [displayText, setDisplayText] = useState('')
  const indexRef = useRef(0)

  useEffect(() => {
    if (!isVisible || !text) {
      setDisplayText('')
      indexRef.current = 0
      return
    }

    indexRef.current = 0
    setDisplayText('')

    const interval = setInterval(() => {
      indexRef.current++
      if (indexRef.current <= text.length) {
        setDisplayText(text.slice(0, indexRef.current))
      } else {
        clearInterval(interval)
      }
    }, typingSpeed)

    return () => clearInterval(interval)
  }, [text, isVisible, typingSpeed])

  return (
    <AnimatePresence>
      {isVisible && text && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 10 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          style={{
            position: 'relative',
            maxWidth: 260,
            minWidth: 100,
            maxHeight: 100,
            overflowY: 'auto',
            overflowX: 'hidden',
            background: 'rgba(255, 252, 240, 0.95)',
            borderRadius: 16,
            padding: '8px 14px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15), 0 0 0 1px rgba(212, 135, 44, 0.3)',
            fontFamily: "'SF Pro Rounded', 'SF Pro Display', -apple-system, sans-serif",
            fontSize: 12,
            lineHeight: 1.4,
            color: '#3D1F0A',
            pointerEvents: 'none'
          }}
        >
          {displayText}
          {indexRef.current < text.length && (
            <motion.span
              animate={{ opacity: [1, 0] }}
              transition={{ duration: 0.5, repeat: Infinity }}
              style={{ fontWeight: 'bold' }}
            >
              |
            </motion.span>
          )}
          {/* Speech bubble tail */}
          <div
            style={{
              position: 'absolute',
              bottom: -10,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '10px solid transparent',
              borderRight: '10px solid transparent',
              borderTop: '12px solid rgba(255, 252, 240, 0.95)'
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
