import { useRef, useState } from 'react'
import DockWindow from './DockWindow'

const dockTargets = ['top', 'bottom', 'left', 'right']

function getActiveDock(bounds, x, y) {
  const localX = x - bounds.left
  const localY = y - bounds.top
  const width = bounds.width
  const height = bounds.height

  if (localX < 0 || localY < 0 || localX > width || localY > height) {
    return null
  }

  const edgeThreshold = 64
  const topThreshold = height * 0.2
  const bottomThreshold = height * 0.8

  if (localX < edgeThreshold) {
    return 'left'
  }
  if (localX > width - edgeThreshold) {
    return 'right'
  }
  if (localY < topThreshold || localY < edgeThreshold) {
    return 'top'
  }
  if (localY > bottomThreshold || localY > height - edgeThreshold) {
    return 'bottom'
  }
  return null
}

function CanvasArea({
  windows,
  onCloseWindow,
  onUpdateWindow,
  onBringToFront,
}) {
  const [dragInfo, setDragInfo] = useState(null)
  const [resizeInfo, setResizeInfo] = useState(null)
  const [dockSplit, setDockSplit] = useState({ horizontal: 50, vertical: 50 })
  const [dockResizeInfo, setDockResizeInfo] = useState(null)
  const canvasRef = useRef(null)
  const dragWindowRef = useRef(null)
  const resizeWindowRef = useRef(null)
  const minDockPercent = 20
  const maxDockPercent = 80
  const minWidth = 220
  const minHeight = 140

  const handleDragStart = (event, windowData) => {
    event.preventDefault()
    event.stopPropagation()

    dragWindowRef.current = windowData
    onBringToFront(windowData.id)

    const canvasBounds = canvasRef.current?.getBoundingClientRect()
    if (!canvasBounds) {
      return
    }

    const localPointerX = event.clientX - canvasBounds.left
    const localPointerY = event.clientY - canvasBounds.top
    const offsetX = localPointerX - windowData.x
    const offsetY = localPointerY - windowData.y
    const pointerId = event.pointerId

    setDragInfo({
      id: windowData.id,
      pointerId,
      offsetX,
      offsetY,
      dockTarget: null,
      pointerX: event.clientX,
      pointerY: event.clientY,
    })

    event.currentTarget.setPointerCapture(pointerId)
  }

  const handlePointerMove = (event) => {
    if (dockResizeInfo) {
      const canvasBounds = canvasRef.current?.getBoundingClientRect()
      if (!canvasBounds) {
        return
      }

      if (dockResizeInfo.axis === 'horizontal') {
        const localX = event.clientX - canvasBounds.left
        const nextSplit = (localX / canvasBounds.width) * 100
        const clamped = Math.min(maxDockPercent, Math.max(minDockPercent, nextSplit))
        setDockSplit((current) => ({ ...current, horizontal: clamped }))
      } else {
        const localY = event.clientY - canvasBounds.top
        const nextSplit = (localY / canvasBounds.height) * 100
        const clamped = Math.min(maxDockPercent, Math.max(minDockPercent, nextSplit))
        setDockSplit((current) => ({ ...current, vertical: clamped }))
      }
      return
    }

    if (resizeInfo) {
      const activeWindow = resizeWindowRef.current
      const canvasBounds = canvasRef.current?.getBoundingClientRect()
      if (!activeWindow || !canvasBounds) {
        return
      }

      const deltaX = event.clientX - resizeInfo.startPointerX
      const deltaY = event.clientY - resizeInfo.startPointerY

      let nextX = resizeInfo.startX
      let nextY = resizeInfo.startY
      let nextWidth = resizeInfo.startWidth
      let nextHeight = resizeInfo.startHeight

      if (resizeInfo.direction.includes('e')) {
        nextWidth = resizeInfo.startWidth + deltaX
      }
      if (resizeInfo.direction.includes('s')) {
        nextHeight = resizeInfo.startHeight + deltaY
      }
      if (resizeInfo.direction.includes('w')) {
        nextWidth = resizeInfo.startWidth - deltaX
        nextX = resizeInfo.startX + deltaX
      }
      if (resizeInfo.direction.includes('n')) {
        nextHeight = resizeInfo.startHeight - deltaY
        nextY = resizeInfo.startY + deltaY
      }

      if (nextWidth < minWidth) {
        if (resizeInfo.direction.includes('w')) {
          nextX -= minWidth - nextWidth
        }
        nextWidth = minWidth
      }

      if (nextHeight < minHeight) {
        if (resizeInfo.direction.includes('n')) {
          nextY -= minHeight - nextHeight
        }
        nextHeight = minHeight
      }

      const maxWidthFromX = canvasBounds.width - nextX
      const maxHeightFromY = canvasBounds.height - nextY
      nextWidth = Math.min(nextWidth, maxWidthFromX)
      nextHeight = Math.min(nextHeight, maxHeightFromY)
      nextX = Math.max(0, nextX)
      nextY = Math.max(0, nextY)

      onUpdateWindow(activeWindow.id, {
        x: nextX,
        y: nextY,
        width: nextWidth,
        height: nextHeight,
      })
      return
    }

    if (!dragInfo) {
      return
    }

    const activeWindow = dragWindowRef.current
    if (!activeWindow) {
      return
    }

    const canvasBounds = canvasRef.current?.getBoundingClientRect()
    if (!canvasBounds) {
      return
    }

    const dockTarget = getActiveDock(canvasBounds, event.clientX, event.clientY)

    if (activeWindow.dock === 'floating') {
      const localPointerX = event.clientX - canvasBounds.left
      const localPointerY = event.clientY - canvasBounds.top
      const x = localPointerX - dragInfo.offsetX
      const y = localPointerY - dragInfo.offsetY
      onUpdateWindow(activeWindow.id, { x, y })
    }

    setDragInfo((current) => {
      if (!current) {
        return current
      }
      return {
        ...current,
        pointerX: event.clientX,
        pointerY: event.clientY,
        dockTarget,
      }
    })
  }

  const handlePointerUp = () => {
    if (dockResizeInfo) {
      setDockResizeInfo(null)
      return
    }

    if (resizeInfo) {
      resizeWindowRef.current = null
      setResizeInfo(null)
      return
    }

    if (!dragInfo) {
      return
    }

    const activeWindow = dragWindowRef.current
    if (activeWindow) {
      if (dragInfo.dockTarget) {
        onUpdateWindow(activeWindow.id, { dock: dragInfo.dockTarget })
      } else if (activeWindow.dock !== 'floating') {
        const canvasBounds = canvasRef.current?.getBoundingClientRect()
        if (canvasBounds) {
          const width = 320
          const height = 220
          const x = Math.max(0, dragInfo.pointerX - canvasBounds.left - width / 2)
          const y = Math.max(0, dragInfo.pointerY - canvasBounds.top - 24)
          onUpdateWindow(activeWindow.id, { dock: 'floating', x, y, width, height })
        }
      }
    }

    dragWindowRef.current = null
    setDragInfo(null)
  }

  const handleResizeStart = (event, windowData, direction) => {
    event.preventDefault()
    event.stopPropagation()
    onBringToFront(windowData.id)
    resizeWindowRef.current = windowData
    setResizeInfo({
      id: windowData.id,
      direction,
      startPointerX: event.clientX,
      startPointerY: event.clientY,
      startX: windowData.x,
      startY: windowData.y,
      startWidth: windowData.width,
      startHeight: windowData.height,
    })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleDockResizeStart = (event, axis) => {
    event.preventDefault()
    event.stopPropagation()
    setDockResizeInfo({ axis })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const floatingWindows = windows.filter((windowData) => windowData.dock === 'floating')
  const topWindows = windows.filter((windowData) => windowData.dock === 'top')
  const bottomWindows = windows.filter((windowData) => windowData.dock === 'bottom')
  const leftWindows = windows.filter((windowData) => windowData.dock === 'left')
  const rightWindows = windows.filter((windowData) => windowData.dock === 'right')
  const maximizedWindows = windows.filter((windowData) => windowData.dock === 'maximized')

  const renderDockRegion = (regionClass, regionWindows, stackDirection, style) => {
    if (regionWindows.length === 0) {
      return null
    }

    return (
      <section className={`dock-region ${regionClass}`} style={style}>
        <div className={`dock-region-grid ${stackDirection}`}>
          {regionWindows.map((windowData) => (
            <DockWindow
              key={windowData.id}
              windowData={windowData}
              isActiveDrag={dragInfo?.id === windowData.id}
              onClose={() => onCloseWindow(windowData.id)}
              onPointerDown={() => onBringToFront(windowData.id)}
              onDragStart={(event) => handleDragStart(event, windowData)}
              onResizeStart={handleResizeStart}
              onDockResizeStart={handleDockResizeStart}
              onUpdateWindow={onUpdateWindow}
              onToggleMaximize={() =>
                onUpdateWindow(windowData.id, {
                  dock: windowData.dock === 'maximized' ? 'floating' : 'maximized',
                })
              }
              onUndock={() =>
                onUpdateWindow(windowData.id, {
                  dock: 'floating',
                  x: 80,
                  y: 80,
                  width: 320,
                  height: 220,
                })
              }
            />
          ))}
        </div>
      </section>
    )
  }

  return (
    <main
      ref={canvasRef}
      className="canvas-area"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="canvas-overlay-grid" />

      {dragInfo && (
        <div className="dock-overlay">
          {dockTargets.map((target) => (
            <div
              key={target}
              className={`dock-zone zone-${target} ${dragInfo.dockTarget === target ? 'active' : ''}`}
            />
          ))}
        </div>
      )}

      {renderDockRegion('region-top', topWindows, 'row', {
        inset: `0 0 ${100 - dockSplit.vertical}% 0`,
      })}
      {renderDockRegion('region-bottom', bottomWindows, 'row', {
        inset: `${dockSplit.vertical}% 0 0 0`,
      })}
      {renderDockRegion('region-left', leftWindows, 'column', {
        inset: `0 ${100 - dockSplit.horizontal}% 0 0`,
      })}
      {renderDockRegion('region-right', rightWindows, 'column', {
        inset: `0 0 0 ${dockSplit.horizontal}%`,
      })}
      {renderDockRegion('region-maximized', maximizedWindows, 'column')}

      {floatingWindows.map((windowData) => (
        <DockWindow
          key={windowData.id}
          windowData={windowData}
          isActiveDrag={dragInfo?.id === windowData.id}
          onClose={() => onCloseWindow(windowData.id)}
          onPointerDown={() => onBringToFront(windowData.id)}
          onDragStart={(event) => handleDragStart(event, windowData)}
          onResizeStart={handleResizeStart}
          onDockResizeStart={handleDockResizeStart}
          onUpdateWindow={onUpdateWindow}
          onToggleMaximize={() =>
            onUpdateWindow(windowData.id, {
              dock: windowData.dock === 'maximized' ? 'floating' : 'maximized',
            })
          }
          onUndock={() =>
            onUpdateWindow(windowData.id, {
              dock: 'floating',
              x: 80,
              y: 80,
              width: 320,
              height: 220,
            })
          }
        />
      ))}
    </main>
  )
}

export default CanvasArea
