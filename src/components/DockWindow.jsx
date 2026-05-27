import { useEffect, useState } from 'react'
import { FaArrowUpRightFromSquare, FaExpand, FaFileArrowUp, FaPanorama, FaPlay, FaUpDownLeftRight, FaXmark } from 'react-icons/fa6'
import Video360Viewer from './Video360Viewer'
import PointCloudViewer from './PointCloudViewer'

function DockWindow({
  windowData,
  isActiveDrag,
  onClose,
  onDragStart,
  onDockResizeStart,
  onResizeStart,
  onToggleMaximize,
  onUpdateWindow,
  onPointerDown,
  onUndock,
}) {
  const [sourceDraft, setSourceDraft] = useState(windowData.videoSource ?? '')
  const [pointCloudDraft, setPointCloudDraft] = useState(windowData.pointCloudSource ?? '')
  const [cameraPoseDraft, setCameraPoseDraft] = useState(windowData.pointCloudCameraPoseSource ?? '')
  const [supports360View, setSupports360View] = useState(false)
  const isFloating = windowData.dock === 'floating'
  const style =
    isFloating
      ? {
          left: `${windowData.x}px`,
          top: `${windowData.y}px`,
          width: `${windowData.width}px`,
          height: `${windowData.height}px`,
          zIndex: windowData.zIndex,
        }
      : undefined
  const isVideoWindow = windowData.type === 'video360'
  const isPointCloudWindow = windowData.type === 'pointcloud'
  const videoViewMode = windowData.videoViewMode ?? 'equirectangular'

  useEffect(() => {
    setSourceDraft(windowData.videoSource ?? '')
  }, [windowData.videoSource])

  useEffect(() => {
    setPointCloudDraft(windowData.pointCloudSource ?? '')
  }, [windowData.pointCloudSource])

  useEffect(() => {
    setCameraPoseDraft(windowData.pointCloudCameraPoseSource ?? '')
  }, [windowData.pointCloudCameraPoseSource])

  useEffect(() => {
    if (!windowData.videoSource) {
      setSupports360View(false)
      return
    }

    let isMounted = true
    const probe = document.createElement('video')
    probe.preload = 'metadata'
    probe.src = windowData.videoSource

    const handleLoadedMetadata = () => {
      if (!isMounted) {
        return
      }
      const ratio = probe.videoWidth > 0 ? probe.videoWidth / probe.videoHeight : 0
      setSupports360View(ratio >= 1.9 && ratio <= 2.1)
    }

    const handleError = () => {
      if (!isMounted) {
        return
      }
      setSupports360View(false)
    }

    probe.addEventListener('loadedmetadata', handleLoadedMetadata)
    probe.addEventListener('error', handleError)

    return () => {
      isMounted = false
      probe.removeEventListener('loadedmetadata', handleLoadedMetadata)
      probe.removeEventListener('error', handleError)
      probe.removeAttribute('src')
      probe.load()
    }
  }, [windowData.videoSource])

  useEffect(() => {
    if (!supports360View && videoViewMode === 'immersive360') {
      onUpdateWindow(windowData.id, { videoViewMode: 'equirectangular' })
    }
  }, [onUpdateWindow, supports360View, videoViewMode, windowData.id])

  const handleSourceSubmit = (event) => {
    event.preventDefault()
    onUpdateWindow(windowData.id, { videoSource: sourceDraft.trim() })
  }

  const handlePointCloudSubmit = (event) => {
    event.preventDefault()
    onUpdateWindow(windowData.id, {
      pointCloudSource: pointCloudDraft.trim(),
      pointCloudCameraPoseSource: cameraPoseDraft.trim(),
    })
  }

  const handlePointCloudFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    const objectUrl = URL.createObjectURL(file)
    onUpdateWindow(windowData.id, { pointCloudSource: objectUrl })
    setPointCloudDraft(objectUrl)
    event.target.value = ''
  }

  const handlePointCloudPoseFileChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    const objectUrl = URL.createObjectURL(file)
    onUpdateWindow(windowData.id, { pointCloudCameraPoseSource: objectUrl })
    setCameraPoseDraft(objectUrl)
    event.target.value = ''
  }

  return (
    <section
      className={`dock-window ${!isFloating ? 'in-dock-grid' : ''} ${windowData.dock !== 'floating' ? `dock-${windowData.dock}` : ''} ${isActiveDrag ? 'dragging' : ''}`}
      style={style}
      onPointerDown={onPointerDown}
    >
      <header className="dock-window-header">
        <button
          type="button"
          className="dock-drag-handle"
          onPointerDown={onDragStart}
          title="Drag to move or dock"
          aria-label={`Move ${windowData.title}`}
        >
          {windowData.title}
        </button>
        <div className="dock-window-actions">
          <button
            type="button"
            className="dock-action"
            onClick={onToggleMaximize}
            title={windowData.dock === 'maximized' ? 'Minimize window' : 'Maximize window'}
            aria-label={`${windowData.dock === 'maximized' ? 'Minimize' : 'Maximize'} ${windowData.title}`}
          >
            <FaExpand />
          </button>
          {windowData.dock !== 'floating' && windowData.dock !== 'maximized' && (
            <button
              type="button"
              className="dock-action"
              onClick={onUndock}
              title="Undock to floating"
              aria-label={`Undock ${windowData.title}`}
            >
              <FaArrowUpRightFromSquare />
            </button>
          )}
          <button
            type="button"
            className="dock-action close"
            onClick={onClose}
            title="Close window"
            aria-label={`Close ${windowData.title}`}
          >
            <FaXmark />
          </button>
        </div>
      </header>
      <div className="dock-window-body">
        {isVideoWindow ? (
          <div className="video-window-content">
            <form className="video-source-form" onSubmit={handleSourceSubmit}>
              <input
                className="video-source-input"
                type="text"
                value={sourceDraft}
                onChange={(event) => setSourceDraft(event.target.value)}
                placeholder="https://example.com/video.mp4"
                aria-label="360 video source"
              />
              <button
                type="submit"
                className="video-source-submit"
                title="Load video source"
                aria-label="Load video source"
              >
                <FaPlay />
              </button>
              {supports360View && (
                <div className="video-mode-switch" role="tablist" aria-label="Video view mode">
                  <button
                    type="button"
                    className={`video-mode-option ${videoViewMode === 'equirectangular' ? 'active' : ''}`}
                    onClick={() => onUpdateWindow(windowData.id, { videoViewMode: 'equirectangular' })}
                    role="tab"
                    aria-selected={videoViewMode === 'equirectangular'}
                    title="Equirectangular view"
                    aria-label="Equirectangular view"
                  >
                    <FaPanorama />
                  </button>
                  <button
                    type="button"
                    className={`video-mode-option ${videoViewMode === 'immersive360' ? 'active' : ''}`}
                    onClick={() => onUpdateWindow(windowData.id, { videoViewMode: 'immersive360' })}
                    role="tab"
                    aria-selected={videoViewMode === 'immersive360'}
                    title="360 interactive view"
                    aria-label="360 interactive view"
                  >
                    <FaUpDownLeftRight />
                  </button>
                </div>
              )}
            </form>
            {windowData.videoSource ? (
              videoViewMode === 'immersive360' && supports360View ? (
                <Video360Viewer source={windowData.videoSource} />
              ) : (
                <video className="window-video-player" src={windowData.videoSource} controls />
              )
            ) : (
              <p className="video-placeholder">Enter an .mp4 source to start playback.</p>
            )}
          </div>
        ) : isPointCloudWindow ? (
          <div className="pointcloud-window-content">
            <form className="video-source-form" onSubmit={handlePointCloudSubmit}>
              <input
                className="video-source-input"
                type="text"
                value={pointCloudDraft}
                onChange={(event) => setPointCloudDraft(event.target.value)}
                placeholder="https://example.com/model.ply"
                aria-label="Point cloud source"
              />
              <button
                type="submit"
                className="video-source-submit"
                title="Load point cloud source"
                aria-label="Load point cloud source"
              >
                <FaPlay />
              </button>
              <label
                className="video-source-submit pointcloud-file-btn"
                title="Choose local .ply file"
                aria-label="Choose local .ply file"
              >
                <FaFileArrowUp />
                <input type="file" accept=".ply" onChange={handlePointCloudFileChange} />
              </label>
            </form>
            <form className="video-source-form" onSubmit={handlePointCloudSubmit}>
              <input
                className="video-source-input"
                type="text"
                value={cameraPoseDraft}
                onChange={(event) => setCameraPoseDraft(event.target.value)}
                placeholder="https://example.com/camera_poses.json"
                aria-label="Camera poses json source"
              />
              <button
                type="submit"
                className="video-source-submit"
                title="Load camera json source"
                aria-label="Load camera json source"
              >
                <FaPlay />
              </button>
              <label
                className="video-source-submit pointcloud-file-btn"
                title="Choose local .json file"
                aria-label="Choose local .json file"
              >
                <FaFileArrowUp />
                <input type="file" accept=".json,application/json" onChange={handlePointCloudPoseFileChange} />
              </label>
            </form>
            <PointCloudViewer
              source={windowData.pointCloudSource}
              cameraPoseSource={windowData.pointCloudCameraPoseSource}
            />
          </div>
        ) : (
          <p>Window is ready</p>
        )}
      </div>
      {isFloating && (
        <>
          <button
            type="button"
            className="resize-handle resize-n"
            onPointerDown={(event) => onResizeStart(event, windowData, 'n')}
            aria-label={`Resize ${windowData.title} from top`}
          />
          <button
            type="button"
            className="resize-handle resize-s"
            onPointerDown={(event) => onResizeStart(event, windowData, 's')}
            aria-label={`Resize ${windowData.title} from bottom`}
          />
          <button
            type="button"
            className="resize-handle resize-e"
            onPointerDown={(event) => onResizeStart(event, windowData, 'e')}
            aria-label={`Resize ${windowData.title} from right`}
          />
          <button
            type="button"
            className="resize-handle resize-w"
            onPointerDown={(event) => onResizeStart(event, windowData, 'w')}
            aria-label={`Resize ${windowData.title} from left`}
          />
          <button
            type="button"
            className="resize-handle resize-ne"
            onPointerDown={(event) => onResizeStart(event, windowData, 'ne')}
            aria-label={`Resize ${windowData.title} from top right`}
          />
          <button
            type="button"
            className="resize-handle resize-nw"
            onPointerDown={(event) => onResizeStart(event, windowData, 'nw')}
            aria-label={`Resize ${windowData.title} from top left`}
          />
          <button
            type="button"
            className="resize-handle resize-se"
            onPointerDown={(event) => onResizeStart(event, windowData, 'se')}
            aria-label={`Resize ${windowData.title} from bottom right`}
          />
          <button
            type="button"
            className="resize-handle resize-sw"
            onPointerDown={(event) => onResizeStart(event, windowData, 'sw')}
            aria-label={`Resize ${windowData.title} from bottom left`}
          />
        </>
      )}
      {!isFloating && windowData.dock === 'left' && (
        <button
          type="button"
          className="dock-resize-handle dock-resize-right"
          onPointerDown={(event) => onDockResizeStart(event, 'horizontal')}
          aria-label={`Resize ${windowData.title} dock width`}
        />
      )}
      {!isFloating && windowData.dock === 'right' && (
        <button
          type="button"
          className="dock-resize-handle dock-resize-left"
          onPointerDown={(event) => onDockResizeStart(event, 'horizontal')}
          aria-label={`Resize ${windowData.title} dock width`}
        />
      )}
      {!isFloating && windowData.dock === 'top' && (
        <button
          type="button"
          className="dock-resize-handle dock-resize-bottom"
          onPointerDown={(event) => onDockResizeStart(event, 'vertical')}
          aria-label={`Resize ${windowData.title} dock height`}
        />
      )}
      {!isFloating && windowData.dock === 'bottom' && (
        <button
          type="button"
          className="dock-resize-handle dock-resize-top"
          onPointerDown={(event) => onDockResizeStart(event, 'vertical')}
          aria-label={`Resize ${windowData.title} dock height`}
        />
      )}
    </section>
  )
}

export default DockWindow
