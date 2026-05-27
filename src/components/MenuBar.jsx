import { useEffect, useRef, useState } from 'react'
import { FaCloud, FaFloppyDisk, FaLayerGroup, FaPlus, FaTrashCan, FaVideo } from 'react-icons/fa6'

const windowTypes = [
  { id: 'panel', label: 'Default panel', icon: FaLayerGroup },
  { id: 'video360', label: '360 video player (.mp4)', icon: FaVideo },
  { id: 'pointcloud', label: 'Point cloud viewer (.ply)', icon: FaCloud },
]

function MenuBar({ onAddWindow, onSaveLayout, onClearSavedLayout, showClearStorage }) {
  const [isTypeMenuOpen, setIsTypeMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!isTypeMenuOpen) {
      return undefined
    }

    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setIsTypeMenuOpen(false)
      }
    }

    window.addEventListener('pointerdown', handlePointerDown)
    return () => window.removeEventListener('pointerdown', handlePointerDown)
  }, [isTypeMenuOpen])

  const handleAddButtonClick = () => {
    setIsTypeMenuOpen((current) => !current)
  }

  const handleSelectType = (type) => {
    onAddWindow(type)
    setIsTypeMenuOpen(false)
  }

  return (
    <aside className="menu-bar">
      <div className="menu-top">
        <div className="menu-add-wrap" ref={menuRef}>
          <button
            type="button"
            className="menu-add-button"
            onClick={handleAddButtonClick}
            aria-label="Add window"
            title="Add window"
          >
            <FaPlus />
          </button>
          {isTypeMenuOpen && (
            <div className="window-type-menu" role="menu" aria-label="Window types">
              {windowTypes.map((windowType) => (
                <button
                  key={windowType.id}
                  type="button"
                  className="window-type-option"
                  onClick={() => handleSelectType(windowType.id)}
                  role="menuitem"
                  title={windowType.label}
                  aria-label={windowType.label}
                >
                  <windowType.icon />
                  {windowType.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="menu-bottom">
        <button
          type="button"
          className="menu-storage-button"
          onClick={onSaveLayout}
          title="Save layout to browser storage"
          aria-label="Save layout to browser storage"
        >
          <FaFloppyDisk />
        </button>
        {showClearStorage && (
          <button
            type="button"
            className="menu-storage-button clear"
            onClick={onClearSavedLayout}
            title="Clear saved browser storage"
            aria-label="Clear saved browser storage"
          >
            <FaTrashCan />
          </button>
        )}
      </div>
    </aside>
  )
}

export default MenuBar
