import React, { useRef, useEffect, useCallback } from 'react'
import type { CharacterState, Emotion } from '../../../shared/types'

interface CharacterProps {
  state: CharacterState
  emotion: Emotion
  size?: number
  voiceLevel?: number // 0-1, audio energy from user's mic
  onDragStart?: () => void
  onDrag?: (deltaX: number, deltaY: number) => void
  onDragEnd?: () => void
}

interface AnimState {
  blinkTimer: number
  isBlinking: boolean
  blinkDuration: number
  eyeLookX: number
  eyeLookY: number
  eyeTargetX: number
  eyeTargetY: number
  mouthOpen: number
  mouthTarget: number
  breathOffset: number
  armSwing: number
  clockAngle: number
  bobOffset: number
  thinkDots: number
  pupilDilate: number
  glowPulse: number
}

export default function Character({
  state,
  emotion,
  size = 280,
  voiceLevel = 0,
  onDragStart,
  onDrag,
  onDragEnd
}: CharacterProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Use refs for rapidly-changing props so they don't trigger useEffect re-runs
  // (voiceLevel updates ~60fps during speech, which would clear the canvas each time)
  const voiceLevelRef = useRef(voiceLevel)
  voiceLevelRef.current = voiceLevel
  const emotionRef = useRef(emotion)
  emotionRef.current = emotion
  const animRef = useRef<AnimState>({
    blinkTimer: 0,
    isBlinking: false,
    blinkDuration: 0,
    eyeLookX: 0,
    eyeLookY: 0,
    eyeTargetX: 0,
    eyeTargetY: 0,
    mouthOpen: 0,
    mouthTarget: 0,
    breathOffset: 0,
    armSwing: 0,
    clockAngle: 0,
    bobOffset: 0,
    thinkDots: 0,
    pupilDilate: 0,
    glowPulse: 0
  })
  const frameRef = useRef<number>(0)
  const isDragging = useRef(false)
  const lastMousePos = useRef({ x: 0, y: 0 })

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      isDragging.current = true
      lastMousePos.current = { x: e.screenX, y: e.screenY }
      onDragStart?.()
    },
    [onDragStart]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging.current) return
      const deltaX = e.screenX - lastMousePos.current.x
      const deltaY = e.screenY - lastMousePos.current.y
      lastMousePos.current = { x: e.screenX, y: e.screenY }
      onDrag?.(deltaX, deltaY)
    },
    [onDrag]
  )

  const handleMouseUp = useCallback(() => {
    isDragging.current = false
    onDragEnd?.()
  }, [onDragEnd])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const padX = size * 0.3 // horizontal padding for arms
    canvas.width = (size + padX * 2) * dpr
    canvas.height = (size + 100) * dpr
    ctx.scale(dpr, dpr)

    let lastTime = performance.now()

    const animate = (time: number): void => {
      const dt = (time - lastTime) / 1000
      lastTime = time

      const anim = animRef.current
      const curVoice = voiceLevelRef.current
      const curEmotion = emotionRef.current

      // Update animation state
      updateAnimation(anim, dt, state, curEmotion, curVoice)

      // Clear canvas
      ctx.clearRect(0, 0, size + padX * 2, size + 100)

      // Draw the character offset by padX so arms have room
      ctx.save()
      ctx.translate(padX, 0)
      try {
        drawCharacter(ctx, size, anim, state, curEmotion, curVoice)
      } catch {
        // Transient canvas error (e.g. negative radius on init frame) — skip frame
      }
      ctx.restore()

      frameRef.current = requestAnimationFrame(animate)
    }

    frameRef.current = requestAnimationFrame(animate)

    return () => cancelAnimationFrame(frameRef.current)
  }, [size, state])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: size + size * 0.3,
        height: size + 50,
        cursor: isDragging.current ? 'grabbing' : 'grab'
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    />
  )
}

function updateAnimation(
  anim: AnimState,
  dt: number,
  state: CharacterState,
  emotion: Emotion,
  voiceLevel: number = 0
): void {
  // Breathing - faster when listening to user
  const breathSpeed = state === 'listening' ? 2.5 + voiceLevel * 2 : 2
  anim.breathOffset += dt * breathSpeed
  if (anim.breathOffset > Math.PI * 2) anim.breathOffset -= Math.PI * 2

  // Clock rotation - spins faster when user is speaking
  anim.clockAngle += dt * (0.5 + (state === 'listening' ? voiceLevel * 1.5 : 0))

  // Glow pulse - more intense glow when listening
  const glowSpeed = state === 'listening' ? 2.5 + voiceLevel * 2 : 1.5
  anim.glowPulse += dt * glowSpeed
  if (anim.glowPulse > Math.PI * 2) anim.glowPulse -= Math.PI * 2

  // Bobbing - responsive to voice energy
  const bobSpeed = state === 'talking' ? 4 : state === 'listening' ? 3 + voiceLevel * 3 : 2
  anim.bobOffset += dt * bobSpeed
  if (anim.bobOffset > Math.PI * 2) anim.bobOffset -= Math.PI * 2

  // Blinking - blink less when actively listening (attentive)
  anim.blinkTimer -= dt
  const blinkChance = state === 'listening' && voiceLevel > 0.3 ? 4 + Math.random() * 6 : 2 + Math.random() * 4
  if (anim.blinkTimer <= 0 && !anim.isBlinking) {
    anim.isBlinking = true
    anim.blinkDuration = 0.15
    anim.blinkTimer = blinkChance
  }
  if (anim.isBlinking) {
    anim.blinkDuration -= dt
    if (anim.blinkDuration <= 0) {
      anim.isBlinking = false
    }
  }

  // Eye look direction
  if (state === 'thinking') {
    anim.eyeTargetX = -2 + Math.sin(anim.breathOffset * 0.5) * 2
    anim.eyeTargetY = -3
  } else if (state === 'listening') {
    // Look straight at user, slight responsive movement from voice
    anim.eyeTargetX = Math.sin(anim.breathOffset * 1.5) * voiceLevel * 1.5
    anim.eyeTargetY = 1 // slightly down, looking at the user
  } else {
    // Idle: occasionally look around
    if (Math.random() < 0.005) {
      anim.eyeTargetX = (Math.random() - 0.5) * 6
      anim.eyeTargetY = (Math.random() - 0.5) * 4
    }
  }
  anim.eyeLookX += (anim.eyeTargetX - anim.eyeLookX) * dt * 4
  anim.eyeLookY += (anim.eyeTargetY - anim.eyeLookY) * dt * 4

  // Mouth
  if (state === 'talking') {
    if (Math.random() < 0.15) {
      anim.mouthTarget = 0.3 + Math.random() * 0.7
    }
  } else if (state === 'listening') {
    // Slight smile that opens a bit in response to voice (like reacting)
    anim.mouthTarget = 0.15 + voiceLevel * 0.2
  } else if (emotion === 'happy' || emotion === 'excited') {
    anim.mouthTarget = 0.3
  } else {
    anim.mouthTarget = 0
  }
  anim.mouthOpen += (anim.mouthTarget - anim.mouthOpen) * dt * 12

  // Arm swing - more animated when listening
  const armSpeed = state === 'talking' ? 3 : state === 'listening' ? 2 + voiceLevel * 2 : state === 'thinking' ? 1.5 : 1
  anim.armSwing += dt * armSpeed

  // Thinking dots
  if (state === 'thinking') {
    anim.thinkDots += dt * 3
  }

  // Pupil size - dilate slightly when listening (engaged)
  const targetDilate =
    emotion === 'surprised' || emotion === 'excited'
      ? 1.3
      : state === 'listening'
        ? 1.1 + voiceLevel * 0.15
        : 1.0
  anim.pupilDilate += (targetDilate - anim.pupilDilate) * dt * 3
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  size: number,
  anim: AnimState,
  state: CharacterState,
  emotion: Emotion,
  voiceLevel: number = 0
): void {
  const cx = size / 2
  const cy = size / 2 - 10
  const bodyRadius = size * 0.32
  const breathY = Math.sin(anim.breathOffset) * 2
  const bobAmplitude = state === 'talking' ? 3 : state === 'listening' ? 2 + voiceLevel * 3 : 1.5
  const bobY = Math.sin(anim.bobOffset) * bobAmplitude

  ctx.save()
  ctx.translate(0, breathY + bobY)

  // === LEGS ===
  drawLegs(ctx, cx, cy + bodyRadius + 15, anim, state)

  // === BODY GLOW === (always golden, no state-specific color changes)
  const glowAlpha = Math.max(0, 0.15 + Math.sin(anim.glowPulse) * 0.08)
  const glowRadius = Math.max(1, bodyRadius * 1.6)
  const glowR = 255
  const glowG = 180
  const glowB = 50
  const innerR = Math.min(bodyRadius * 0.8, glowRadius - 1)
  const glow = ctx.createRadialGradient(cx, cy, Math.max(0, innerR), cx, cy, glowRadius)
  glow.addColorStop(0, `rgba(${glowR}, ${glowG}, ${glowB}, ${glowAlpha})`)
  glow.addColorStop(1, `rgba(${glowR}, ${glowG}, ${glowB}, 0)`)
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2)
  ctx.fill()

  // === BODY (clock face) ===
  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.1)'
  ctx.beginPath()
  ctx.ellipse(cx, cy + bodyRadius + 50, bodyRadius * 0.7, 12, 0, 0, Math.PI * 2)
  ctx.fill()

  // Main body - golden gradient
  const bodyGrad = ctx.createRadialGradient(
    cx - bodyRadius * 0.3,
    cy - bodyRadius * 0.3,
    0,
    cx,
    cy,
    bodyRadius
  )
  bodyGrad.addColorStop(0, '#FFD700')
  bodyGrad.addColorStop(0.6, '#F5A623')
  bodyGrad.addColorStop(1, '#D4872C')
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2)
  ctx.fill()

  // Body outline
  ctx.strokeStyle = '#B8741A'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2)
  ctx.stroke()

  // Inner ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius - 8, 0, Math.PI * 2)
  ctx.stroke()

  // === CLOCK MARKERS ===
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2
    const innerR = bodyRadius - 15
    const outerR = bodyRadius - 8
    ctx.strokeStyle = '#8B5E14'
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.5
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR)
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR)
    ctx.stroke()
  }

  // === CLOCK HANDS ===
  const hourAngle = anim.clockAngle * 0.1 - Math.PI / 2
  const minuteAngle = anim.clockAngle - Math.PI / 2

  // Hour hand
  ctx.strokeStyle = '#5C3D0E'
  ctx.lineWidth = 3.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(
    cx + Math.cos(hourAngle) * bodyRadius * 0.35,
    cy + Math.sin(hourAngle) * bodyRadius * 0.35
  )
  ctx.stroke()

  // Minute hand
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(
    cx + Math.cos(minuteAngle) * bodyRadius * 0.5,
    cy + Math.sin(minuteAngle) * bodyRadius * 0.5
  )
  ctx.stroke()

  // Center pin
  ctx.fillStyle = '#5C3D0E'
  ctx.beginPath()
  ctx.arc(cx, cy, 3, 0, Math.PI * 2)
  ctx.fill()

  // === EYES ===
  drawEyes(ctx, cx, cy - bodyRadius * 0.15, bodyRadius, anim, emotion)

  // === MOUTH ===
  drawMouth(ctx, cx, cy + bodyRadius * 0.28, anim, emotion)

  // === HAT / TOP ===
  // Small decorative dome on top
  ctx.fillStyle = '#D4872C'
  ctx.beginPath()
  ctx.arc(cx, cy - bodyRadius - 2, 8, Math.PI, 0)
  ctx.fill()
  ctx.strokeStyle = '#B8741A'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy - bodyRadius - 2, 8, Math.PI, 0)
  ctx.stroke()

  // === HIGHLIGHT ===
  const highlight = ctx.createRadialGradient(
    cx - bodyRadius * 0.3,
    cy - bodyRadius * 0.4,
    0,
    cx - bodyRadius * 0.3,
    cy - bodyRadius * 0.4,
    bodyRadius * 0.5
  )
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.25)')
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = highlight
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius - 2, 0, Math.PI * 2)
  ctx.fill()

  // === ARMS === (drawn after body so they're visible on both sides)
  drawArms(ctx, cx, cy, bodyRadius, anim, state)

  // === STATE INDICATORS ===
  if (state === 'thinking') {
    drawThinkingDots(ctx, cx - 15, cy - bodyRadius - 25, anim)
  } else if (state === 'listening') {
    drawListeningWaves(ctx, cx, cy - bodyRadius - 20, anim, voiceLevel)
  }

  ctx.restore()
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bodyRadius: number,
  anim: AnimState,
  emotion: Emotion
): void {
  const eyeSpacing = bodyRadius * 0.35
  const eyeSize = bodyRadius * 0.16

  for (const side of [-1, 1]) {
    const ex = cx + side * eyeSpacing
    const ey = cy

    // Eye white
    const eyeH = anim.isBlinking ? eyeSize * 0.1 : eyeSize
    const squint = emotion === 'happy' || emotion === 'proud' ? 0.7 : 1.0

    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.ellipse(ex, ey, eyeSize * 1.2, eyeH * squint, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(ex, ey, eyeSize * 1.2, eyeH * squint, 0, 0, Math.PI * 2)
    ctx.stroke()

    if (!anim.isBlinking) {
      // Pupil
      const pupilSize = eyeSize * 0.55 * anim.pupilDilate
      ctx.fillStyle = '#2C1810'
      ctx.beginPath()
      ctx.arc(
        ex + anim.eyeLookX * 0.8,
        ey + anim.eyeLookY * 0.5,
        pupilSize,
        0,
        Math.PI * 2
      )
      ctx.fill()

      // Pupil highlight
      ctx.fillStyle = '#FFFFFF'
      ctx.beginPath()
      ctx.arc(
        ex + anim.eyeLookX * 0.8 + pupilSize * 0.35,
        ey + anim.eyeLookY * 0.5 - pupilSize * 0.35,
        pupilSize * 0.3,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }

    // Eyebrow
    const browY = ey - eyeSize * 1.5
    const browRaise = emotion === 'surprised' ? -4 : emotion === 'concerned' ? (side === -1 ? -2 : 2) : 0
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(ex - eyeSize * 1.0, browY + browRaise * (side === -1 ? 1 : -1))
    ctx.quadraticCurveTo(
      ex,
      browY - 5 + browRaise,
      ex + eyeSize * 1.0,
      browY + browRaise * (side === -1 ? -1 : 1)
    )
    ctx.stroke()
  }
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  anim: AnimState,
  emotion: Emotion
): void {
  const mouthWidth = 25
  const openAmount = anim.mouthOpen

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (emotion === 'happy' || emotion === 'excited' || emotion === 'proud') {
    // Smile
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(cx - mouthWidth, cy)
    ctx.quadraticCurveTo(cx, cy + 15 + openAmount * 10, cx + mouthWidth, cy)
    ctx.stroke()

    if (openAmount > 0.2) {
      // Open mouth fill
      ctx.fillStyle = '#3D1F0A'
      ctx.beginPath()
      ctx.moveTo(cx - mouthWidth * 0.8, cy)
      ctx.quadraticCurveTo(cx, cy + 12 + openAmount * 10, cx + mouthWidth * 0.8, cy)
      ctx.closePath()
      ctx.fill()

      // Tongue
      if (openAmount > 0.5) {
        ctx.fillStyle = '#E87461'
        ctx.beginPath()
        ctx.ellipse(cx, cy + 8 + openAmount * 5, 8, 5, 0, 0, Math.PI)
        ctx.fill()
      }
    }
  } else if (emotion === 'concerned') {
    // Worried mouth
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(cx - mouthWidth * 0.7, cy + 5)
    ctx.quadraticCurveTo(cx, cy - 5, cx + mouthWidth * 0.7, cy + 5)
    ctx.stroke()
  } else if (emotion === 'surprised') {
    // O mouth
    ctx.fillStyle = '#3D1F0A'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 3, 10, 12 * Math.max(openAmount, 0.5), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 2
    ctx.stroke()
  } else {
    // Neutral / small smile
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(cx - mouthWidth * 0.6, cy)
    ctx.quadraticCurveTo(cx, cy + 5 + openAmount * 12, cx + mouthWidth * 0.6, cy)
    ctx.stroke()

    if (openAmount > 0.2) {
      ctx.fillStyle = '#3D1F0A'
      ctx.beginPath()
      ctx.moveTo(cx - mouthWidth * 0.5, cy)
      ctx.quadraticCurveTo(cx, cy + 4 + openAmount * 12, cx + mouthWidth * 0.5, cy)
      ctx.closePath()
      ctx.fill()
    }
  }
}

function drawArms(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bodyRadius: number,
  anim: AnimState,
  state: CharacterState
): void {
  const armLength = bodyRadius * 0.7
  const swing = Math.sin(anim.armSwing) * 0.3

  for (const side of [-1, 1]) {
    const shoulderX = cx + side * bodyRadius * 0.85
    const shoulderY = cy + bodyRadius * 0.15

    let elbowOffsetX: number
    let elbowOffsetY: number
    let handOffsetX: number
    let handOffsetY: number

    if (state === 'thinking' && side === 1) {
      // Right hand on chin — arm goes up and inward
      elbowOffsetX = side * armLength * 0.3
      elbowOffsetY = -armLength * 0.3
      handOffsetX = -armLength * 0.1
      handOffsetY = -armLength * 0.3
    } else if (state === 'talking') {
      // Gesturing while talking
      elbowOffsetX = side * armLength * (0.5 + swing * 0.3)
      elbowOffsetY = armLength * (0.2 + swing * 0.2)
      handOffsetX = side * armLength * (0.35 + swing * 0.2)
      handOffsetY = armLength * 0.15
    } else {
      // Idle — arms hang to the sides with gentle swing
      elbowOffsetX = side * armLength * (0.45 + swing * 0.15)
      elbowOffsetY = armLength * 0.35
      handOffsetX = side * armLength * (0.3 + swing * 0.1)
      handOffsetY = armLength * 0.25
    }

    const elbowX = shoulderX + elbowOffsetX
    const elbowY = shoulderY + elbowOffsetY
    const handX = elbowX + handOffsetX
    const handY = elbowY + handOffsetY

    // Arm
    ctx.strokeStyle = '#D4872C'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(shoulderX, shoulderY)
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY)
    ctx.stroke()

    // Outline
    ctx.strokeStyle = '#B8741A'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(shoulderX, shoulderY)
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY)
    ctx.stroke()

    // Hand (white glove)
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.arc(handX, handY, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#CCCCCC'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
}

function drawLegs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  anim: AnimState,
  state: CharacterState
): void {
  const legLength = 40
  const swing = Math.sin(anim.armSwing * 0.8) * (state === 'idle' ? 0.1 : 0.2)

  for (const side of [-1, 1]) {
    const hipX = cx + side * 15
    const hipY = cy
    const kneeAngle = side * swing
    const footX = hipX + Math.sin(kneeAngle) * 10
    const footY = hipY + legLength

    // Leg
    ctx.strokeStyle = '#D4872C'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(hipX, hipY)
    ctx.lineTo(footX, footY)
    ctx.stroke()

    ctx.strokeStyle = '#B8741A'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(hipX, hipY)
    ctx.lineTo(footX, footY)
    ctx.stroke()

    // Shoe
    ctx.fillStyle = '#5C3D0E'
    ctx.beginPath()
    ctx.ellipse(footX + side * 4, footY + 3, 12, 7, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawThinkingDots(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  anim: AnimState
): void {
  for (let i = 0; i < 3; i++) {
    const dotAlpha = (Math.sin(anim.thinkDots - i * 0.8) + 1) / 2
    ctx.fillStyle = `rgba(180, 130, 50, ${dotAlpha * 0.8})`
    ctx.beginPath()
    ctx.arc(x + i * 12, y, 4, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawListeningWaves(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  anim: AnimState,
  voiceLevel: number = 0
): void {
  const numWaves = voiceLevel > 0.3 ? 4 : 3
  for (let i = 0; i < numWaves; i++) {
    const waveAlpha = (Math.sin(anim.breathOffset * 2 - i * 0.6) + 1) / 2
    const intensityBoost = voiceLevel * 0.4
    const waveRadius = Math.max(1, 8 + i * (8 + voiceLevel * 4))
    const alpha = Math.min(1, waveAlpha * 0.6 + intensityBoost)
    ctx.strokeStyle = `rgba(100, 200, 255, ${alpha})`
    ctx.lineWidth = 2 + voiceLevel * 1.5
    ctx.beginPath()
    ctx.arc(cx, y, waveRadius, -Math.PI * 0.7, -Math.PI * 0.3)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, y, waveRadius, -Math.PI * 0.7 + Math.PI, -Math.PI * 0.3 + Math.PI)
    ctx.stroke()
  }
}
