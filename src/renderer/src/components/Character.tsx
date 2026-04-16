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

  // Main body - richer golden gradient (multi-stop for depth)
  const bodyGrad = ctx.createRadialGradient(
    cx - bodyRadius * 0.35,
    cy - bodyRadius * 0.4,
    0,
    cx,
    cy + bodyRadius * 0.2,
    bodyRadius * 1.15
  )
  bodyGrad.addColorStop(0, '#FFF4C4')     // bright highlight
  bodyGrad.addColorStop(0.25, '#FFD86B')  // warm gold
  bodyGrad.addColorStop(0.6, '#F5A623')   // main amber
  bodyGrad.addColorStop(0.88, '#D4872C')  // shadow side
  bodyGrad.addColorStop(1, '#A06418')     // deep rim shadow
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2)
  ctx.fill()

  // Bottom rim shadow — adds 3D spherical look
  const rimShadow = ctx.createRadialGradient(cx, cy + bodyRadius * 0.3, bodyRadius * 0.6, cx, cy, bodyRadius)
  rimShadow.addColorStop(0, 'rgba(0, 0, 0, 0)')
  rimShadow.addColorStop(1, 'rgba(92, 45, 5, 0.35)')
  ctx.fillStyle = rimShadow
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2)
  ctx.fill()

  // Body outline
  ctx.strokeStyle = '#8A5410'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2)
  ctx.stroke()

  // Inner ring — subtle decorative band
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius - 8, 0, Math.PI * 2)
  ctx.stroke()

  // Second decorative ring
  ctx.strokeStyle = 'rgba(138, 84, 16, 0.25)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, bodyRadius - 5, 0, Math.PI * 2)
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

  // === CHEEKS === (pink blush, rosier when happy/excited/proud)
  drawCheeks(ctx, cx, cy + bodyRadius * 0.08, bodyRadius, emotion)

  // === MOUTH ===
  drawMouth(ctx, cx, cy + bodyRadius * 0.3, anim, emotion)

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
  const eyeSpacing = bodyRadius * 0.36
  const eyeSize = bodyRadius * 0.18

  for (const side of [-1, 1]) {
    const ex = cx + side * eyeSpacing
    const ey = cy

    const squint = emotion === 'happy' || emotion === 'proud' ? 0.7 : emotion === 'excited' ? 1.1 : 1.0
    const eyeH = anim.isBlinking ? eyeSize * 0.08 : eyeSize * squint
    const eyeW = eyeSize * 1.25

    // === Eye socket shadow (gives depth) ===
    ctx.fillStyle = 'rgba(92, 61, 14, 0.15)'
    ctx.beginPath()
    ctx.ellipse(ex + 1, ey + 1.5, eyeW + 1, eyeH + 1, 0, 0, Math.PI * 2)
    ctx.fill()

    // === Eye white with subtle gradient ===
    const eyeGrad = ctx.createRadialGradient(ex, ey - eyeH * 0.3, 0, ex, ey, eyeW)
    eyeGrad.addColorStop(0, '#FFFFFF')
    eyeGrad.addColorStop(1, '#F5EEE0')
    ctx.fillStyle = eyeGrad
    ctx.beginPath()
    ctx.ellipse(ex, ey, eyeW, eyeH, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(ex, ey, eyeW, eyeH, 0, 0, Math.PI * 2)
    ctx.stroke()

    if (!anim.isBlinking) {
      // === Iris (colored ring around pupil) — warm amber to match clock theme ===
      const irisSize = eyeSize * 0.72 * anim.pupilDilate
      const irisX = ex + anim.eyeLookX * 0.8
      const irisY = ey + anim.eyeLookY * 0.5
      const irisGrad = ctx.createRadialGradient(irisX, irisY, 0, irisX, irisY, irisSize)
      irisGrad.addColorStop(0, '#8B6B35')
      irisGrad.addColorStop(0.6, '#5C3D0E')
      irisGrad.addColorStop(1, '#2C1810')
      ctx.fillStyle = irisGrad
      ctx.beginPath()
      ctx.arc(irisX, irisY, irisSize, 0, Math.PI * 2)
      ctx.fill()

      // === Pupil (black center) ===
      const pupilSize = irisSize * 0.55
      ctx.fillStyle = '#111111'
      ctx.beginPath()
      ctx.arc(irisX, irisY, pupilSize, 0, Math.PI * 2)
      ctx.fill()

      // === Big catchlight (top-left) ===
      ctx.fillStyle = '#FFFFFF'
      ctx.beginPath()
      ctx.arc(
        irisX - irisSize * 0.35,
        irisY - irisSize * 0.35,
        pupilSize * 0.55,
        0,
        Math.PI * 2
      )
      ctx.fill()

      // === Small catchlight (bottom-right) ===
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.beginPath()
      ctx.arc(
        irisX + irisSize * 0.3,
        irisY + irisSize * 0.3,
        pupilSize * 0.22,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }

    // === Upper eyelid line (shadow on top of eye) ===
    if (!anim.isBlinking) {
      ctx.strokeStyle = 'rgba(92, 61, 14, 0.35)'
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(ex - eyeW, ey - eyeH * 0.2)
      ctx.quadraticCurveTo(ex, ey - eyeH * 1.05, ex + eyeW, ey - eyeH * 0.2)
      ctx.stroke()
    }

    // === Eyelashes (a few on the outer corner) ===
    if (!anim.isBlinking) {
      ctx.strokeStyle = '#3D1F0A'
      ctx.lineWidth = 1.2
      ctx.lineCap = 'round'
      const outer = side // -1 left lashes go left, 1 right lashes go right
      for (let i = 0; i < 3; i++) {
        const t = i / 2
        const lashStartX = ex + outer * eyeW * (0.4 + t * 0.5)
        const lashStartY = ey - eyeH * (1 - t * 0.3)
        const lashEndX = lashStartX + outer * 3
        const lashEndY = lashStartY - 4
        ctx.beginPath()
        ctx.moveTo(lashStartX, lashStartY)
        ctx.lineTo(lashEndX, lashEndY)
        ctx.stroke()
      }
    }

    // === Eyebrow — emotional ===
    const browY = ey - eyeSize * 1.7
    const browRaise =
      emotion === 'surprised' ? -6 :
      emotion === 'excited' ? -3 :
      emotion === 'concerned' ? (side === -1 ? -3 : 3) :
      emotion === 'proud' ? -1 : 0
    ctx.strokeStyle = '#5C3D0E'
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(ex - eyeSize * 1.1, browY + browRaise * (side === -1 ? 1 : -1))
    ctx.quadraticCurveTo(
      ex,
      browY - 6 + browRaise,
      ex + eyeSize * 1.1,
      browY + browRaise * (side === -1 ? -1 : 1)
    )
    ctx.stroke()
  }
}

function drawCheeks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bodyRadius: number,
  emotion: Emotion
): void {
  const intensity =
    emotion === 'excited' ? 0.45 :
    emotion === 'happy' || emotion === 'proud' ? 0.32 :
    emotion === 'surprised' ? 0.28 :
    emotion === 'concerned' ? 0.18 : 0.22

  const cheekOffsetX = bodyRadius * 0.55
  const cheekRadius = bodyRadius * 0.13

  for (const side of [-1, 1]) {
    const px = cx + side * cheekOffsetX
    const py = cy
    const grad = ctx.createRadialGradient(px, py, 0, px, py, cheekRadius)
    grad.addColorStop(0, `rgba(255, 130, 140, ${intensity})`)
    grad.addColorStop(0.6, `rgba(255, 130, 140, ${intensity * 0.4})`)
    grad.addColorStop(1, 'rgba(255, 130, 140, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(px, py, cheekRadius, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  anim: AnimState,
  emotion: Emotion
): void {
  const mouthWidth = 28
  const openAmount = anim.mouthOpen

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Lip color - natural pinkish-brown
  const lipColor = '#B8564A'
  const lipShadow = '#8A3A30'
  const mouthInside = '#4A1F18'

  if (emotion === 'happy' || emotion === 'excited' || emotion === 'proud') {
    // === Smile with lips ===
    const smileDepth = 14 + openAmount * 12
    const mw = emotion === 'excited' ? mouthWidth * 1.1 : mouthWidth

    if (openAmount > 0.15) {
      // Open mouth fill (dark interior)
      ctx.fillStyle = mouthInside
      ctx.beginPath()
      ctx.moveTo(cx - mw * 0.85, cy)
      ctx.quadraticCurveTo(cx, cy + smileDepth, cx + mw * 0.85, cy)
      ctx.quadraticCurveTo(cx, cy + smileDepth * 0.55, cx - mw * 0.85, cy)
      ctx.closePath()
      ctx.fill()

      // Teeth (top row) — little white strip when mouth is open enough
      if (openAmount > 0.3) {
        ctx.fillStyle = '#FFFFFF'
        ctx.beginPath()
        ctx.moveTo(cx - mw * 0.7, cy + 1)
        ctx.quadraticCurveTo(cx, cy + 5, cx + mw * 0.7, cy + 1)
        ctx.quadraticCurveTo(cx, cy + 3, cx - mw * 0.7, cy + 1)
        ctx.closePath()
        ctx.fill()
      }

      // Tongue
      if (openAmount > 0.55) {
        const tongueGrad = ctx.createRadialGradient(cx, cy + smileDepth * 0.6, 0, cx, cy + smileDepth * 0.6, 10)
        tongueGrad.addColorStop(0, '#F18075')
        tongueGrad.addColorStop(1, '#C25046')
        ctx.fillStyle = tongueGrad
        ctx.beginPath()
        ctx.ellipse(cx, cy + smileDepth * 0.75, 9, 5, 0, 0, Math.PI)
        ctx.fill()
      }
    }

    // Upper lip
    ctx.strokeStyle = lipShadow
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx - mw, cy)
    ctx.quadraticCurveTo(cx - mw * 0.4, cy - 2, cx, cy - 1)
    ctx.quadraticCurveTo(cx + mw * 0.4, cy - 2, cx + mw, cy)
    ctx.stroke()

    // Lower lip (the smile curve itself) — with color fill
    ctx.fillStyle = lipColor
    ctx.beginPath()
    ctx.moveTo(cx - mw, cy)
    ctx.quadraticCurveTo(cx, cy + smileDepth, cx + mw, cy)
    ctx.quadraticCurveTo(cx, cy + smileDepth + 3, cx - mw, cy)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = lipShadow
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cx - mw, cy)
    ctx.quadraticCurveTo(cx, cy + smileDepth, cx + mw, cy)
    ctx.stroke()
  } else if (emotion === 'concerned') {
    // Frown with lips
    ctx.fillStyle = lipColor
    ctx.beginPath()
    ctx.moveTo(cx - mouthWidth * 0.75, cy + 5)
    ctx.quadraticCurveTo(cx, cy - 4, cx + mouthWidth * 0.75, cy + 5)
    ctx.quadraticCurveTo(cx, cy - 1, cx - mouthWidth * 0.75, cy + 5)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = lipShadow
    ctx.lineWidth = 1.5
    ctx.stroke()
  } else if (emotion === 'surprised') {
    // "O" mouth with lip outline
    const oH = 11 * Math.max(openAmount, 0.7)
    ctx.fillStyle = mouthInside
    ctx.beginPath()
    ctx.ellipse(cx, cy + 4, 9, oH, 0, 0, Math.PI * 2)
    ctx.fill()
    // Lip outline
    ctx.strokeStyle = lipColor
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.ellipse(cx, cy + 4, 9, oH, 0, 0, Math.PI * 2)
    ctx.stroke()
    // Inner lip shadow
    ctx.strokeStyle = lipShadow
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(cx, cy + 4, 9, oH, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    // Neutral - soft gentle smile with lips
    if (openAmount > 0.15) {
      ctx.fillStyle = mouthInside
      ctx.beginPath()
      ctx.moveTo(cx - mouthWidth * 0.55, cy)
      ctx.quadraticCurveTo(cx, cy + 4 + openAmount * 12, cx + mouthWidth * 0.55, cy)
      ctx.closePath()
      ctx.fill()
    }

    ctx.strokeStyle = lipColor
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(cx - mouthWidth * 0.6, cy)
    ctx.quadraticCurveTo(cx, cy + 5 + openAmount * 10, cx + mouthWidth * 0.6, cy)
    ctx.stroke()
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
