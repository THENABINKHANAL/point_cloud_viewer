import { useEffect, useMemo, useRef, useState } from 'react'
import { FaExpand, FaPause, FaPlay, FaVolumeHigh, FaVolumeXmark } from 'react-icons/fa6'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

function Video360Viewer({ source }) {
  const mountRef = useRef(null)
  const wrapRef = useRef(null)
  const videoRef = useRef(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [orientationLabel, setOrientationLabel] = useState('Yaw 0.0°  Roll 0.0°  Pitch 0.0°')

  const timeLabel = useMemo(() => {
    const toClock = (seconds) => {
      const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
      const mins = Math.floor(safeSeconds / 60)
      const secs = safeSeconds % 60
      return `${mins}:${String(secs).padStart(2, '0')}`
    }
    return `${toClock(currentTime)} / ${toClock(duration)}`
  }, [currentTime, duration])

  useEffect(() => {
    const mount = mountRef.current
    const video = videoRef.current
    if (!mount || !video || !source) {
      return undefined
    }

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1100)
    camera.position.set(0, 0, 0.1)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    mount.appendChild(renderer.domElement)

    video.crossOrigin = 'anonymous'
    video.preload = 'auto'
    video.src = source
    video.playsInline = true
    video.load()
    video.play().catch(() => {})

    const texture = new THREE.VideoTexture(video)
    texture.colorSpace = THREE.SRGBColorSpace

    const geometry = new THREE.SphereGeometry(500, 60, 40)
    geometry.scale(-1, 1, 1)
    const material = new THREE.MeshBasicMaterial({ map: texture })
    const mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableZoom = true
    controls.enablePan = false
    controls.rotateSpeed = -0.25
    controls.target.set(0, 0, 0)
    controls.update()

    const updateOrientationLabel = () => {
      const forward = new THREE.Vector3()
      camera.getWorldDirection(forward)
      const yaw = THREE.MathUtils.radToDeg(Math.atan2(forward.x, -forward.z))
      const pitch = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1)))
      const roll = THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').z)
      setOrientationLabel(
        `Yaw ${yaw.toFixed(1)}°  Roll ${roll.toFixed(1)}°  Pitch ${pitch.toFixed(1)}°`,
      )
    }
    updateOrientationLabel()

    const resizeObserver = new ResizeObserver(() => {
      const width = mount.clientWidth
      const height = mount.clientHeight
      if (!width || !height) {
        return
      }
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    resizeObserver.observe(mount)

    let rafId
    const renderLoop = () => {
      controls.update()
      updateOrientationLabel()
      renderer.render(scene, camera)
      rafId = window.requestAnimationFrame(renderLoop)
    }
    renderLoop()

    return () => {
      window.cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.dispose()
      geometry.dispose()
      material.dispose()
      texture.dispose()
      video.pause()
      video.removeAttribute('src')
      video.load()
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [source])

  useEffect(() => {
    const video = videoRef.current
    if (!video) {
      return undefined
    }

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)
    const handleTimeUpdate = () => setCurrentTime(video.currentTime || 0)
    const handleLoadedMetadata = () => setDuration(video.duration || 0)
    const handleVolumeChange = () => {
      setVolume(video.volume)
      setIsMuted(video.muted)
    }

    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    video.addEventListener('durationchange', handleLoadedMetadata)
    video.addEventListener('volumechange', handleVolumeChange)

    return () => {
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
      video.removeEventListener('durationchange', handleLoadedMetadata)
      video.removeEventListener('volumechange', handleVolumeChange)
    }
  }, [])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) {
      return
    }
    if (video.paused) {
      video.play().catch(() => {})
      return
    }
    video.pause()
  }

  const handleSeek = (event) => {
    const video = videoRef.current
    if (!video) {
      return
    }
    const value = Number(event.target.value)
    video.currentTime = value
    setCurrentTime(value)
  }

  const toggleMute = () => {
    const video = videoRef.current
    if (!video) {
      return
    }
    video.muted = !video.muted
  }

  const handleVolumeChange = (event) => {
    const video = videoRef.current
    if (!video) {
      return
    }
    const value = Number(event.target.value)
    video.volume = value
    if (value > 0 && video.muted) {
      video.muted = false
    }
  }

  const enterFullscreen = () => {
    wrapRef.current?.requestFullscreen?.()
  }

  return (
    <div className="video-360-wrap" ref={wrapRef}>
      <div className="video-360-canvas" ref={mountRef}>
        <div className="video-360-orientation">{orientationLabel}</div>
      </div>
      <video ref={videoRef} className="video-360-hidden-media" />
      <div className="video-360-controls">
        <button
          type="button"
          className="video-control-btn"
          onClick={togglePlay}
          title={isPlaying ? 'Pause' : 'Play'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <FaPause /> : <FaPlay />}
        </button>
        <input
          className="video-time-slider"
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={handleSeek}
        />
        <span className="video-time-label">{timeLabel}</span>
        <button
          type="button"
          className="video-control-btn"
          onClick={toggleMute}
          title={isMuted ? 'Unmute' : 'Mute'}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? <FaVolumeXmark /> : <FaVolumeHigh />}
        </button>
        <input
          className="video-volume-slider"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={isMuted ? 0 : volume}
          onChange={handleVolumeChange}
        />
        <button
          type="button"
          className="video-control-btn"
          onClick={enterFullscreen}
          title="Fullscreen"
          aria-label="Fullscreen"
        >
          <FaExpand />
        </button>
      </div>
    </div>
  )
}

export default Video360Viewer
