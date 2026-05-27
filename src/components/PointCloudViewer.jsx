import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'
import { FaArrowLeft, FaArrowRight, FaArrowUpAZ, FaLocationDot } from 'react-icons/fa6'

const MOVE_KEYS = ['w', 'a', 's', 'd', 'q', 'e']
const POSE_FIELDS = ['r11', 'r12', 'r13', 't1', 'r21', 'r22', 'r23', 't2', 'r31', 'r32', 'r33', 't3']

function parseCameraPoseJson(jsonText) {
  const raw = typeof jsonText === 'string' ? jsonText.trim() : ''
  const start = raw.indexOf('[')
  const end = raw.lastIndexOf(']')
  const candidate = start >= 0 && end > start ? raw.slice(start, end + 1) : raw

  let parsed
  try {
    parsed = JSON.parse(candidate)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) {
    return []
  }
  const poses = []
  for (const row of parsed) {
    const ex = row?.extrinsic_3x4
    if (!Array.isArray(ex) || ex.length !== 3) {
      continue
    }
    const values = {
      r11: Number(ex[0]?.[0]),
      r12: Number(ex[0]?.[1]),
      r13: Number(ex[0]?.[2]),
      t1: Number(ex[0]?.[3]),
      r21: Number(ex[1]?.[0]),
      r22: Number(ex[1]?.[1]),
      r23: Number(ex[1]?.[2]),
      t2: Number(ex[1]?.[3]),
      r31: Number(ex[2]?.[0]),
      r32: Number(ex[2]?.[1]),
      r33: Number(ex[2]?.[2]),
      t3: Number(ex[2]?.[3]),
    }
    if (POSE_FIELDS.some((field) => !Number.isFinite(values[field]))) {
      continue
    }
    poses.push(values)
  }
  return poses
}

function PointCloudViewer({ source, cameraPoseSource }) {
  const mountRef = useRef(null)
  const runtimeRef = useRef(null)
  const nextCircleIdRef = useRef(1)
  const lockCameraToCircleRef = useRef(false)
  const selectedCircleRef = useRef(null)
  const camRingAngleRef = useRef(0)
  const camRingAngularSpeedRef = useRef(0.8)
  const [error, setError] = useState('')
  const [isActive, setIsActive] = useState(false)
  const [flipY, setFlipY] = useState(false)
  const [pointSize, setPointSize] = useState(0.02)
  const [showCameraPoints, setShowCameraPoints] = useState(true)
  const [cameraPoses, setCameraPoses] = useState([])
  const [activePoseIndex, setActivePoseIndex] = useState(0)
  const [circles, setCircles] = useState([])
  const [selectedCircleId, setSelectedCircleId] = useState(null)
  const [sphereFilterInfo, setSphereFilterInfo] = useState('')
  const [lockCameraToCircle, setLockCameraToCircle] = useState(false)
  const selectedCircle = circles.find((circle) => circle.id === selectedCircleId) ?? null

  useEffect(() => {
    lockCameraToCircleRef.current = lockCameraToCircle
    if (!lockCameraToCircle) {
      return
    }
    const runtime = runtimeRef.current
    const activeCircle = selectedCircleRef.current
    if (!runtime?.camera || !runtime?.modelRoot || !activeCircle) {
      return
    }
    runtime.modelRoot.updateMatrixWorld(true)
    const centerWorld = new THREE.Vector3(
      activeCircle.position.x,
      activeCircle.position.y,
      activeCircle.position.z,
    ).applyMatrix4(runtime.modelRoot.matrixWorld)
    const delta = runtime.camera.position.clone().sub(centerWorld)
    const angle = Math.atan2(delta.z, delta.x)
    camRingAngleRef.current = Number.isFinite(angle) ? angle : 0
  }, [lockCameraToCircle])

  useEffect(() => {
    selectedCircleRef.current = selectedCircle
  }, [selectedCircle])

  useEffect(() => {
    if (!cameraPoseSource) {
      setCameraPoses([])
      setActivePoseIndex(0)
      return
    }

    let cancelled = false
    const loadCameraPoses = async () => {
      try {
        const response = await fetch(cameraPoseSource)
        if (!response.ok) {
          throw new Error('JSON request failed')
        }
        const jsonText = await response.text()
        if (cancelled) {
          return
        }
        const poses = parseCameraPoseJson(jsonText)
        setCameraPoses(poses)
        setActivePoseIndex(0)
      } catch {
        if (!cancelled) {
          setCameraPoses([])
        }
      }
    }

    loadCameraPoses()
    return () => {
      cancelled = true
    }
  }, [cameraPoseSource])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount || !source) {
      setError('')
      return undefined
    }

    let isDisposed = false
    const pressed = new Set()

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x020617)
    scene.add(new THREE.AmbientLight(0xffffff, 0.9))

    const camera = new THREE.PerspectiveCamera(65, 1, 0.01, 5000)
    camera.position.set(0, 0, 3)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.domElement.style.position = 'absolute'
    renderer.domElement.style.inset = '0'
    renderer.domElement.style.zIndex = '1'
    mount.appendChild(renderer.domElement)
    const controls = new TrackballControls(camera, renderer.domElement)
    controls.rotateSpeed = 4.0
    controls.zoomSpeed = 1.25
    controls.panSpeed = 0.85
    controls.staticMoving = true
    controls.noRoll = false
    controls.target.set(0, 0, 0)

    const loader = new PLYLoader()
    let cloudGeometry = null
    let cloudMaterial = null
    let cloud = null
    let cameraPointsGeometry = null
    let cameraPointsMaterial = null
    let cameraPoints = null
    const cloudCenter = new THREE.Vector3(0, 0, 0)
    const modelRoot = new THREE.Group()
    const circleLayer = new THREE.Group()
    const circleObjects = new Map()
    scene.add(modelRoot)
    modelRoot.add(circleLayer)

    const transformControls = new TransformControls(camera, renderer.domElement)
    transformControls.setMode('rotate')
    transformControls.setSpace('world')
    transformControls.setSize(1.05)
    transformControls.showX = true
    transformControls.showY = true
    transformControls.showZ = true
    transformControls.attach(modelRoot)
    const transformHelper = transformControls.getHelper()
    transformHelper.traverse((node) => {
      const material = node.material
      if (Array.isArray(material)) {
        material.forEach((item) => {
          if (!item) return
          item.depthTest = true
          item.depthWrite = false
          item.transparent = true
          item.opacity = 0.6
        })
        return
      }
      if (material) {
        material.depthTest = true
        material.depthWrite = false
        material.transparent = true
        material.opacity = 0.6
      }
    })
    transformControls.addEventListener('dragging-changed', (event) => {
      controls.enabled = !event.value
    })
    transformHelper.renderOrder = 1
    scene.add(transformHelper)

    const toLocalCameraCenter = (pose) => {
      const worldToCamera = new THREE.Matrix3().set(
        pose.r11,
        pose.r12,
        pose.r13,
        pose.r21,
        pose.r22,
        pose.r23,
        pose.r31,
        pose.r32,
        pose.r33,
      )
      const cameraToWorld = worldToCamera.clone().transpose()
      const t = new THREE.Vector3(pose.t1, pose.t2, pose.t3)
      const cameraCenter = t.clone().applyMatrix3(cameraToWorld).multiplyScalar(-1)

      const ySign = flipY ? -1 : 1
      cameraCenter.y *= ySign
      return cameraCenter.sub(cloudCenter)
    }

    const applyPoseByIndex = (index) => {
      if (index < 0 || index >= cameraPoses.length) {
        return
      }
      const localCameraCenter = toLocalCameraCenter(cameraPoses[index])
      modelRoot.updateMatrixWorld(true)
      const worldCameraCenter = localCameraCenter.clone().applyMatrix4(modelRoot.matrixWorld)
      camera.position.copy(worldCameraCenter)

      let directionLocal = new THREE.Vector3(0, 0, -1)
      if (cameraPoses.length >= 2) {
        const maxStep = 10
        const samples = []
        for (let step = 1; step <= maxStep; step += 1) {
          const prevIdx = index - step
          const nextIdx = index + step

          if (nextIdx < cameraPoses.length) {
            const next = toLocalCameraCenter(cameraPoses[nextIdx])
            const v = next.sub(localCameraCenter)
            if (v.lengthSq() > 1e-10) {
              samples.push(v.normalize())
            }
          }

          if (prevIdx >= 0) {
            const prev = toLocalCameraCenter(cameraPoses[prevIdx])
            const v = localCameraCenter.clone().sub(prev)
            if (v.lengthSq() > 1e-10) {
              samples.push(v.normalize())
            }
          }
        }

        if (samples.length > 0) {
          const reference = samples[0].clone()
          const cosThreshold = Math.cos(THREE.MathUtils.degToRad(55))
          const inliers = samples.filter((sample) => reference.dot(sample) >= cosThreshold)
          const toAverage = inliers.length > 0 ? inliers : samples
          directionLocal = toAverage.reduce((acc, sample) => acc.add(sample), new THREE.Vector3(0, 0, 0))
        }
      }
      if (directionLocal.lengthSq() < 1e-12) {
        directionLocal.set(0, 0, -1)
      }
      const worldLookTarget = localCameraCenter
        .clone()
        .add(directionLocal.normalize())
        .applyMatrix4(modelRoot.matrixWorld)
      camera.lookAt(worldLookTarget)

      controls.target.copy(worldLookTarget)
      controls.update()
    }

    runtimeRef.current = {
      camera,
      applyPoseByIndex,
      material: null,
      controls,
      defaultDistance: 1,
      cameraPoints: null,
      circleLayer,
      circleObjects,
      cloudMesh: null,
      basePosition: null,
      baseColor: null,
      modelRoot,
      transformHelper,
    }

    const loadPointCloud = async () => {
      try {
        const geometry = await loader.loadAsync(source)
        if (isDisposed) {
          geometry.dispose()
          return
        }

        geometry.computeBoundingSphere()
        geometry.computeVertexNormals()

        const colorAttribute = geometry.getAttribute('color')
        const hasColor = Boolean(colorAttribute && colorAttribute.itemSize >= 3)
        if (hasColor && colorAttribute) {
          let needsNormalize = !colorAttribute.normalized
          if (needsNormalize) {
            let maxChannel = 0
            for (let i = 0; i < colorAttribute.count; i += 1) {
              maxChannel = Math.max(
                maxChannel,
                colorAttribute.getX(i),
                colorAttribute.getY(i),
                colorAttribute.getZ(i),
              )
            }
            needsNormalize = maxChannel > 1
          }
          if (needsNormalize) {
            const normalized = new Float32Array(colorAttribute.count * 3)
            for (let i = 0; i < colorAttribute.count; i += 1) {
              normalized[i * 3] = colorAttribute.getX(i) / 255
              normalized[i * 3 + 1] = colorAttribute.getY(i) / 255
              normalized[i * 3 + 2] = colorAttribute.getZ(i) / 255
            }
            geometry.setAttribute('color', new THREE.BufferAttribute(normalized, 3))
          }
        }

        const material = new THREE.PointsMaterial({
          size: pointSize,
          sizeAttenuation: true,
          vertexColors: hasColor,
          color: hasColor ? '#ffffff' : '#94a3b8',
        })

        const points = new THREE.Points(geometry, material)
        const center = geometry.boundingSphere?.center ?? new THREE.Vector3()
        cloudCenter.copy(center)
        points.position.set(-center.x, -center.y, -center.z)
        points.scale.y = flipY ? -1 : 1
        modelRoot.add(points)
        cloudGeometry = geometry
        cloudMaterial = material
        cloud = points

        const radius = Math.max(geometry.boundingSphere?.radius ?? 1, 0.2)
        camera.position.set(0, 0, radius * 2.2)
        camera.near = Math.max(0.001, radius / 2000)
        camera.far = Math.max(100, radius * 30)
        camera.updateProjectionMatrix()
        controls.target.set(0, 0, 0)
        controls.update()
        runtimeRef.current = {
          camera,
          applyPoseByIndex,
          material,
          controls,
          defaultDistance: radius * 2.2,
          cameraPoints: null,
          circleLayer,
          circleObjects,
          cloudMesh: points,
          basePosition: geometry.getAttribute('position'),
          baseColor: geometry.getAttribute('color') ?? null,
          modelRoot,
          transformHelper,
        }

        if (cameraPoses.length > 0) {
          const cameraPositions = new Float32Array(cameraPoses.length * 3)
          for (let i = 0; i < cameraPoses.length; i += 1) {
            const cameraCenter = toLocalCameraCenter(cameraPoses[i])
            cameraPositions[i * 3] = cameraCenter.x
            cameraPositions[i * 3 + 1] = cameraCenter.y
            cameraPositions[i * 3 + 2] = cameraCenter.z
          }
          cameraPointsGeometry = new THREE.BufferGeometry()
          cameraPointsGeometry.setAttribute('position', new THREE.BufferAttribute(cameraPositions, 3))
          cameraPointsMaterial = new THREE.PointsMaterial({
            color: '#ef4444',
            size: Math.max(radius * 0.012, 0.01),
            sizeAttenuation: true,
          })
          cameraPoints = new THREE.Points(cameraPointsGeometry, cameraPointsMaterial)
          cameraPoints.visible = showCameraPoints
          modelRoot.add(cameraPoints)
          runtimeRef.current = {
            camera,
            applyPoseByIndex,
            material,
            controls,
            defaultDistance: radius * 2.2,
            cameraPoints,
            circleLayer,
            circleObjects,
            cloudMesh: points,
            basePosition: geometry.getAttribute('position'),
            baseColor: geometry.getAttribute('color') ?? null,
            modelRoot,
            transformHelper,
          }
        }

        setError('')
      } catch {
        if (!isDisposed) {
          setError('Unable to load .ply file.')
        }
      }
    }

    loadPointCloud()

    const velocity = new THREE.Vector3()
    const direction = new THREE.Vector3()
    const forward = new THREE.Vector3()
    const right = new THREE.Vector3()
    const vertical = new THREE.Vector3()
    const clock = new THREE.Clock()

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()
      if (key === 'arrowleft') {
        setActivePoseIndex((current) => Math.max(0, current - 1))
        event.preventDefault()
        return
      }
      if (key === 'arrowright') {
        setActivePoseIndex((current) => Math.min(Math.max(cameraPoses.length - 1, 0), current + 1))
        event.preventDefault()
        return
      }
      if (MOVE_KEYS.includes(key) || key === 'shift') {
        pressed.add(key)
        event.preventDefault()
      }
    }

    const handleKeyUp = (event) => {
      pressed.delete(event.key.toLowerCase())
    }

    const handlePointerDown = () => {
      mount.focus()
      setIsActive(true)
    }

    const handleBlur = () => {
      pressed.clear()
      setIsActive(false)
    }

    mount.tabIndex = 0
    mount.addEventListener('keydown', handleKeyDown)
    mount.addEventListener('keyup', handleKeyUp)
    mount.addEventListener('pointerdown', handlePointerDown)
    mount.addEventListener('blur', handleBlur)

    const resizeObserver = new ResizeObserver(() => {
      const width = mount.clientWidth
      const height = mount.clientHeight
      if (!width || !height) {
        return
      }
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
      controls.handleResize()
    })
    resizeObserver.observe(mount)

    let rafId
    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05)
      const speed = pressed.has('shift') ? 1.6 : 0.45

      direction.set(0, 0, 0)
      if (pressed.has('w')) direction.z -= 1
      if (pressed.has('s')) direction.z += 1
      if (pressed.has('a')) direction.x -= 1
      if (pressed.has('d')) direction.x += 1
      if (pressed.has('q')) direction.y -= 1
      if (pressed.has('e')) direction.y += 1

      if (direction.lengthSq() > 0) {
        direction.normalize()
        camera.getWorldDirection(forward)
        forward.y = 0
        if (forward.lengthSq() < 1e-8) {
          forward.set(0, 0, -1)
        } else {
          forward.normalize()
        }
        right.crossVectors(forward, camera.up).normalize()
        vertical.set(0, 1, 0)
        velocity
          .copy(forward)
          .multiplyScalar(-direction.z)
          .addScaledVector(right, direction.x)
          .addScaledVector(vertical, direction.y)
          .multiplyScalar(speed * delta)
        camera.position.add(velocity)
        controls.target.add(velocity)
      }

      controls.update()
      const lockActive = lockCameraToCircleRef.current
      const activeCircle = selectedCircleRef.current
      if (lockActive && activeCircle) {
        modelRoot.updateMatrixWorld(true)
        const centerWorld = new THREE.Vector3(
          activeCircle.position.x,
          activeCircle.position.y,
          activeCircle.position.z,
        ).applyMatrix4(modelRoot.matrixWorld)
        camRingAngleRef.current += camRingAngularSpeedRef.current * delta
        let angle = camRingAngleRef.current
        if (!Number.isFinite(angle)) {
          angle = 0
          camRingAngleRef.current = 0
        }
        const radius = Math.max(activeCircle.radius, 0.001)
        camera.position.set(
          centerWorld.x + Math.cos(angle) * radius,
          centerWorld.y,
          centerWorld.z + Math.sin(angle) * radius,
        )
        camera.lookAt(centerWorld)
        controls.target.copy(centerWorld)
      }
      if (transformHelper?.position) {
        transformHelper.position.copy(modelRoot.position)
      }
      renderer.render(scene, camera)
      rafId = window.requestAnimationFrame(animate)
    }
    animate()

    return () => {
      isDisposed = true
      window.cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.dispose()
      transformControls.dispose()
      scene.remove(transformHelper)
      mount.removeEventListener('keydown', handleKeyDown)
      mount.removeEventListener('keyup', handleKeyUp)
      mount.removeEventListener('pointerdown', handlePointerDown)
      mount.removeEventListener('blur', handleBlur)
      pressed.clear()

      if (cloud) {
        modelRoot.remove(cloud)
      }
      if (cameraPoints) {
        modelRoot.remove(cameraPoints)
      }
      for (const mesh of circleObjects.values()) {
        circleLayer.remove(mesh)
        mesh.geometry?.dispose?.()
        mesh.material?.dispose?.()
      }
      circleObjects.clear()
      cloudGeometry?.dispose()
      cloudMaterial?.dispose()
      cameraPointsGeometry?.dispose()
      cameraPointsMaterial?.dispose()

      renderer.dispose()
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement)
      }
      runtimeRef.current = null
    }
  }, [cameraPoses, flipY, source])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime || cameraPoses.length === 0) {
      return
    }
    runtime.applyPoseByIndex?.(activePoseIndex)
  }, [activePoseIndex, cameraPoses])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime?.material) {
      return
    }
    runtime.material.size = pointSize
    runtime.material.needsUpdate = true
  }, [pointSize])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime?.cameraPoints) {
      return
    }
    runtime.cameraPoints.visible = showCameraPoints
  }, [showCameraPoints])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime?.circleLayer || !runtime?.circleObjects) {
      return
    }

    const existingIds = new Set(runtime.circleObjects.keys())
    for (const circle of circles) {
      existingIds.delete(circle.id)
      let circleMesh = runtime.circleObjects.get(circle.id)
      if (!circleMesh) {
        const geometry = new THREE.RingGeometry(0.98, 1.02, 96)
        const material = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
        circleMesh = new THREE.Mesh(geometry, material)
        circleMesh.rotation.x = Math.PI / 2
        runtime.circleLayer.add(circleMesh)
        runtime.circleObjects.set(circle.id, circleMesh)
      }

      circleMesh.scale.setScalar(Math.max(circle.radius, 0.001))
      circleMesh.position.set(circle.position.x, circle.position.y, circle.position.z)
      circleMesh.material.color.set(circle.id === selectedCircleId ? 0xfbbf24 : 0x38bdf8)
      circleMesh.visible = !lockCameraToCircle
    }

    for (const removedId of existingIds) {
      const mesh = runtime.circleObjects.get(removedId)
      if (!mesh) {
        continue
      }
      runtime.circleLayer.remove(mesh)
      mesh.geometry?.dispose?.()
      mesh.material?.dispose?.()
      runtime.circleObjects.delete(removedId)
    }
  }, [circles, lockCameraToCircle, selectedCircleId])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime?.transformHelper) {
      return
    }
    runtime.transformHelper.visible = !lockCameraToCircle
  }, [lockCameraToCircle])

  useEffect(() => {
    if (lockCameraToCircle && !selectedCircle) {
      setLockCameraToCircle(false)
    }
  }, [lockCameraToCircle, selectedCircle])

  const addCircle = () => {
    const runtime = runtimeRef.current
    const id = `circle-${nextCircleIdRef.current}`
    nextCircleIdRef.current += 1
    let position = { x: 0, y: 0, z: 0 }
    let radius = 0.5
    if (runtime?.controls?.target) {
      const localTarget = runtime.controls.target.clone()
      runtime.cloudMesh?.parent?.worldToLocal(localTarget)
      position = { x: localTarget.x, y: localTarget.y, z: localTarget.z }
      radius = Math.max((runtime.defaultDistance ?? 1) * 0.08, 0.5)
    }
    const newCircle = {
      id,
      radius,
      position,
    }
    setCircles((current) => [...current, newCircle])
    setSelectedCircleId(id)
    setSphereFilterInfo('')
  }

  const updateSelectedCircle = (patch) => {
    if (!selectedCircleId) {
      return
    }
    setCircles((current) =>
      current.map((circle) => {
        if (circle.id !== selectedCircleId) {
          return circle
        }
        return { ...circle, ...patch }
      }),
    )
  }

  const applySelectedSphereFilter = () => {
    const runtime = runtimeRef.current
    if (!runtime?.cloudMesh || !runtime?.basePosition || !selectedCircle) {
      return
    }

    const basePosition = runtime.basePosition
    const baseColor = runtime.baseColor
    const pointCount = basePosition.count
    const center = selectedCircle.position
    const radius = Math.max(selectedCircle.radius, 0.0001)
    const radiusSq = radius * radius

    const mesh = runtime.cloudMesh
    const offsetX = mesh.position.x
    const offsetY = mesh.position.y
    const offsetZ = mesh.position.z
    const scaleY = mesh.scale.y

    const keep = []
    for (let i = 0; i < pointCount; i += 1) {
      const x = basePosition.getX(i) + offsetX
      const y = basePosition.getY(i) * scaleY + offsetY
      const z = basePosition.getZ(i) + offsetZ
      const dx = x - center.x
      const dy = y - center.y
      const dz = z - center.z
      if (dx * dx + dy * dy + dz * dz <= radiusSq) {
        keep.push(i)
      }
    }

    const filteredPosition = new Float32Array(keep.length * 3)
    const filteredColor = baseColor ? new Float32Array(keep.length * 3) : null
    for (let j = 0; j < keep.length; j += 1) {
      const index = keep[j]
      filteredPosition[j * 3] = basePosition.getX(index)
      filteredPosition[j * 3 + 1] = basePosition.getY(index)
      filteredPosition[j * 3 + 2] = basePosition.getZ(index)
      if (filteredColor) {
        filteredColor[j * 3] = baseColor.getX(index)
        filteredColor[j * 3 + 1] = baseColor.getY(index)
        filteredColor[j * 3 + 2] = baseColor.getZ(index)
      }
    }

    const nextGeometry = new THREE.BufferGeometry()
    nextGeometry.setAttribute('position', new THREE.BufferAttribute(filteredPosition, 3))
    if (filteredColor) {
      nextGeometry.setAttribute('color', new THREE.BufferAttribute(filteredColor, 3))
    }

    const oldGeometry = mesh.geometry
    mesh.geometry = nextGeometry
    oldGeometry?.dispose?.()
    setSphereFilterInfo(`Sphere kept ${keep.length.toLocaleString()} / ${pointCount.toLocaleString()} points`)
  }

  return (
    <div className="pointcloud-wrap">
      <div className="pointcloud-controls">
        <button
          type="button"
          className={`pointcloud-control-btn ${flipY ? 'active' : ''}`}
          onClick={() => setFlipY((current) => !current)}
          title="Flip Y axis"
          aria-label="Flip Y axis"
        >
          <FaArrowUpAZ />
        </button>
        <input
          className="pointcloud-size-slider"
          type="range"
          min={0.001}
          max={0.08}
          step={0.001}
          value={pointSize}
          onChange={(event) => setPointSize(Number(event.target.value))}
          title="Point size"
          aria-label="Point size"
        />
        <button
          type="button"
          className={`pointcloud-control-btn ${showCameraPoints ? 'active' : ''}`}
          onClick={() => setShowCameraPoints((current) => !current)}
          title={showCameraPoints ? 'Hide camera points' : 'Show camera points'}
          aria-label={showCameraPoints ? 'Hide camera points' : 'Show camera points'}
        >
          <FaLocationDot />
        </button>
        <button
          type="button"
          className="pointcloud-control-btn"
          onClick={addCircle}
          title="Add circle"
          aria-label="Add circle"
        >
          +
        </button>
        <select
          className="pointcloud-circle-select"
          value={selectedCircleId ?? ''}
          onChange={(event) => setSelectedCircleId(event.target.value || null)}
          aria-label="Select circle"
        >
          <option value="">Circle</option>
          {circles.map((circle, index) => (
            <option key={circle.id} value={circle.id}>
              {`Circle ${index + 1}`}
            </option>
          ))}
        </select>
        <input
          className="pointcloud-size-slider"
          type="range"
          min={0.05}
          max={5}
          step={0.01}
          value={selectedCircle?.radius ?? 0.5}
          disabled={!selectedCircle}
          onChange={(event) => updateSelectedCircle({ radius: Number(event.target.value) })}
          title="Circle radius"
          aria-label="Circle radius"
        />
        {selectedCircle && (
          <>
            <input
              className="pointcloud-pos-input"
              type="number"
              step={0.05}
              value={selectedCircle.position.x}
              onChange={(event) =>
                updateSelectedCircle({
                  position: {
                    ...selectedCircle.position,
                    x: Number(event.target.value),
                  },
                })
              }
              aria-label="Circle X position"
            />
            <input
              className="pointcloud-pos-input"
              type="number"
              step={0.05}
              value={selectedCircle.position.y}
              onChange={(event) =>
                updateSelectedCircle({
                  position: {
                    ...selectedCircle.position,
                    y: Number(event.target.value),
                  },
                })
              }
              aria-label="Circle Y position"
            />
            <input
              className="pointcloud-pos-input"
              type="number"
              step={0.05}
              value={selectedCircle.position.z}
              onChange={(event) =>
                updateSelectedCircle({
                  position: {
                    ...selectedCircle.position,
                    z: Number(event.target.value),
                  },
                })
              }
              aria-label="Circle Z position"
            />
            <button
              type="button"
              className="pointcloud-control-btn"
              onClick={applySelectedSphereFilter}
              title="Keep points inside selected sphere"
              aria-label="Keep points inside selected sphere"
            >
              Sphere
            </button>
            <button
              type="button"
              className={`pointcloud-control-btn ${lockCameraToCircle ? 'active' : ''}`}
              onClick={() => setLockCameraToCircle((current) => !current)}
              title={lockCameraToCircle ? 'Unlock camera from circle' : 'Lock camera to circle ring'}
              aria-label={lockCameraToCircle ? 'Unlock camera from circle' : 'Lock camera to circle ring'}
            >
              CamRing
            </button>
          </>
        )}
        <button
          type="button"
          className="pointcloud-control-btn"
          onClick={() => setActivePoseIndex((current) => Math.max(0, current - 1))}
          disabled={cameraPoses.length === 0 || activePoseIndex === 0}
          title="Previous camera point"
          aria-label="Previous camera point"
        >
          <FaArrowLeft />
        </button>
        <button
          type="button"
          className="pointcloud-control-btn"
          onClick={() =>
            setActivePoseIndex((current) => Math.min(Math.max(cameraPoses.length - 1, 0), current + 1))
          }
          disabled={cameraPoses.length === 0 || activePoseIndex >= cameraPoses.length - 1}
          title="Next camera point"
          aria-label="Next camera point"
        >
          <FaArrowRight />
        </button>
      </div>
      <div
        className={`pointcloud-canvas ${isActive ? 'active' : ''}`}
        ref={mountRef}
        aria-label="Point cloud viewport"
      />
      {error && <p className="pointcloud-status error">{error}</p>}
      {!error && sphereFilterInfo && <p className="pointcloud-status">{sphereFilterInfo}</p>}
      {!error && !source && <p className="pointcloud-status">Provide a .ply source to render.</p>}
      {!error && source && (
        <p className="pointcloud-status">
          Drag the center RGB rings to rotate by axis. Wheel zooms, right-drag pans, W/A/S/D/Q/E moves camera.
          Camera poses:
          {` ${cameraPoses.length > 0 ? `${activePoseIndex + 1}/${cameraPoses.length}` : '0/0'}`}
        </p>
      )}
    </div>
  )
}

export default PointCloudViewer
