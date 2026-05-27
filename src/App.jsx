import { useEffect, useState } from 'react'
import MenuBar from './components/MenuBar'
import CanvasArea from './components/CanvasArea'

const STORAGE_KEY = 'dock-layout-v1'

function App() {
  const [windows, setWindows] = useState([])
  const [zCounter, setZCounter] = useState(1)
  const [hasSavedState, setHasSavedState] = useState(false)

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) {
      setHasSavedState(false)
      return
    }

    try {
      const parsed = JSON.parse(saved)
      const savedWindows = Array.isArray(parsed?.windows) ? parsed.windows : []
      const savedZCounter = Number.isFinite(parsed?.zCounter) ? parsed.zCounter : 1
      setWindows(savedWindows)
      setZCounter(savedZCounter)
      setHasSavedState(true)
    } catch {
      setHasSavedState(false)
    }
  }, [])

  const createWindowByType = (type, index, zIndex) => {
    const offset = index * 18
    const baseWindow = {
      id: `window-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      dock: 'floating',
      x: 70 + offset,
      y: 70 + offset,
      width: 320,
      height: 220,
      zIndex,
      type,
    }

    if (type === 'video360') {
      return {
        ...baseWindow,
        title: '360 Video Player',
        width: 560,
        height: 360,
        videoSource: '',
        videoViewMode: 'equirectangular',
      }
    }

    if (type === 'pointcloud') {
      return {
        ...baseWindow,
        title: 'Point Cloud Viewer',
        width: 620,
        height: 420,
        pointCloudSource: '',
        pointCloudCameraPoseSource: '',
      }
    }

    return {
      ...baseWindow,
      title: `Panel ${index + 1}`,
    }
  }

  const addWindow = (type = 'panel') => {
    const id = `window-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    setWindows((current) => {
      return [
        ...current,
        { ...createWindowByType(type, current.length, zCounter + 1), id },
      ]
    })
    setZCounter((value) => value + 1)
  }

  const closeWindow = (id) => {
    setWindows((current) => current.filter((windowItem) => windowItem.id !== id))
  }

  const updateWindow = (id, patch) => {
    setWindows((current) =>
      current.map((windowItem) => {
        if (windowItem.id !== id) {
          return windowItem
        }
        return { ...windowItem, ...patch }
      }),
    )
  }

  const bringWindowToFront = (id) => {
    const nextZ = zCounter + 1
    setZCounter(nextZ)
    updateWindow(id, { zIndex: nextZ })
  }

  const saveLayout = () => {
    const payload = {
      windows,
      zCounter,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    setHasSavedState(true)
  }

  const clearSavedLayout = () => {
    window.localStorage.removeItem(STORAGE_KEY)
    setHasSavedState(false)
  }

  return (
    <div className="app-shell">
      <MenuBar
        onAddWindow={addWindow}
        onSaveLayout={saveLayout}
        onClearSavedLayout={clearSavedLayout}
        showClearStorage={hasSavedState}
      />
      <CanvasArea
        windows={windows}
        onCloseWindow={closeWindow}
        onUpdateWindow={updateWindow}
        onBringToFront={bringWindowToFront}
      />
    </div>
  )
}

export default App
