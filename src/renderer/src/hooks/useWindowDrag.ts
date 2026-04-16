import { useCallback } from 'react'

export function useWindowDrag(): {
  onDragStart: () => void
  onDrag: (deltaX: number, deltaY: number) => void
  onDragEnd: () => void
} {
  const onDragStart = useCallback(() => {
    // Could track drag state if needed
  }, [])

  const onDrag = useCallback((deltaX: number, deltaY: number) => {
    window.api.dragWindow(deltaX, deltaY)
  }, [])

  const onDragEnd = useCallback(() => {
    // Could save position if needed
  }, [])

  return { onDragStart, onDrag, onDragEnd }
}
