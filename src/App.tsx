import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Box, Camera, Cpu, ImageUp, Layers3, Radar, Rotate3D, Sparkles, Workflow } from 'lucide-react'
import './App.css'

type DepthStats = {
  points: number
  near: number
  far: number
  avg: number
  resolution: string
  source: string
}

type Point = {
  x: number
  y: number
  z: number
  depth: number
  r: number
  g: number
  b: number
  edge: number
}

const WORK_W = 192
const WORK_H = 128
const initialStats: DepthStats = { points: 0, near: 0, far: 0, avg: 0, resolution: '—', source: 'Synthetic sample' }

function clamp(value: number, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function heat(depth: number) {
  const stops = [
    [18, 30, 150],
    [0, 210, 255],
    [76, 255, 150],
    [255, 226, 80],
    [255, 52, 88],
  ]
  const scaled = clamp(depth) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(scaled))
  const t = scaled - i
  return [
    Math.round(mix(stops[i][0], stops[i + 1][0], t)),
    Math.round(mix(stops[i][1], stops[i + 1][1], t)),
    Math.round(mix(stops[i][2], stops[i + 1][2], t)),
  ]
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawSampleScene(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = 960
  canvas.height = 640
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height)
  sky.addColorStop(0, '#7ac7ff')
  sky.addColorStop(0.48, '#d6f4ff')
  sky.addColorStop(0.49, '#8bd16f')
  sky.addColorStop(1, '#45553f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#ecf1f5'
  ctx.fillRect(70, 150, 230, 200)
  ctx.fillStyle = '#a7b4c2'
  ctx.fillRect(100, 190, 52, 64)
  ctx.fillRect(190, 190, 52, 64)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(50, 150)
  ctx.lineTo(185, 68)
  ctx.lineTo(320, 150)
  ctx.fill()

  ctx.fillStyle = '#707b85'
  ctx.beginPath()
  ctx.moveTo(350, 640)
  ctx.lineTo(620, 640)
  ctx.lineTo(565, 355)
  ctx.lineTo(425, 355)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.45)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(485, 640)
  ctx.lineTo(495, 355)
  ctx.stroke()

  ctx.fillStyle = '#1b72bf'
  ctx.fillRect(640, 210, 210, 128)
  ctx.fillStyle = '#155899'
  ctx.fillRect(850, 246, 58, 92)
  ctx.fillStyle = '#252b33'
  for (const x of [675, 805, 872]) {
    ctx.beginPath()
    ctx.arc(x, 345, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#8b98a8'
    ctx.beginPath()
    ctx.arc(x, 345, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#252b33'
  }

  ctx.fillStyle = '#f3f6f8'
  drawRoundedRect(ctx, 250, 345, 210, 78, 24)
  ctx.fill()
  ctx.fillStyle = '#b8c2cb'
  ctx.fillRect(288, 325, 88, 46)
  ctx.fillStyle = '#111821'
  ctx.beginPath()
  ctx.arc(295, 424, 24, 0, Math.PI * 2)
  ctx.arc(414, 424, 24, 0, Math.PI * 2)
  ctx.fill()

  for (let i = 0; i < 16; i += 1) {
    const x = 40 + i * 58
    ctx.fillStyle = `rgba(${40 + i * 9}, ${95 + i * 6}, 60, .86)`
    ctx.beginPath()
    ctx.moveTo(x, 275)
    ctx.lineTo(x + 42, 275)
    ctx.lineTo(x + 20, 130 + (i % 4) * 12)
    ctx.fill()
  }

  ctx.fillStyle = 'rgba(3,10,24,.62)'
  drawRoundedRect(ctx, 24, 24, 420, 88, 22)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = '800 30px system-ui, sans-serif'
  ctx.fillText('Synthetic road scene', 48, 62)
  ctx.font = '500 17px system-ui, sans-serif'
  ctx.fillStyle = '#b9f7ff'
  ctx.fillText('Upload/take a photo to make your own depth map.', 48, 91)
}

function App() {
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const cloudCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const workingCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const pointsRef = useRef<Point[]>([])
  const animationRef = useRef(0)
  const [stats, setStats] = useState<DepthStats>(initialStats)
  const [status, setStatus] = useState('Synthetic scene ready. Take or upload a photo to build a depth map.')
  const [cameraOn, setCameraOn] = useState(false)
  const [rotation, setRotation] = useState(28)
  const [density, setDensity] = useState(4)
  const [depthBoost, setDepthBoost] = useState(1.08)

  useEffect(() => {
    const canvas = sourceCanvasRef.current
    if (!canvas) return
    drawSampleScene(canvas)
    analyzePhoto('Synthetic sample')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let start = performance.now()
    const render = (time: number) => {
      const wobble = Math.sin((time - start) / 1800) * 8
      drawPointCloud(rotation + wobble)
      animationRef.current = requestAnimationFrame(render)
    }
    animationRef.current = requestAnimationFrame(render)
    return () => cancelAnimationFrame(animationRef.current)
  }, [rotation, density])

  function analyzePhoto(source: string) {
    const sourceCanvas = sourceCanvasRef.current
    const depthCanvas = depthCanvasRef.current
    const workingCanvas = workingCanvasRef.current ?? document.createElement('canvas')
    workingCanvasRef.current = workingCanvas
    if (!sourceCanvas || !depthCanvas) return

    workingCanvas.width = WORK_W
    workingCanvas.height = WORK_H
    const wctx = workingCanvas.getContext('2d', { willReadFrequently: true })
    const dctx = depthCanvas.getContext('2d')
    if (!wctx || !dctx) return

    wctx.drawImage(sourceCanvas, 0, 0, WORK_W, WORK_H)
    const image = wctx.getImageData(0, 0, WORK_W, WORK_H)
    const data = image.data
    const depth = new Float32Array(WORK_W * WORK_H)
    const edges = new Float32Array(WORK_W * WORK_H)
    let total = 0
    let near = 0
    let far = 1

    for (let y = 0; y < WORK_H; y += 1) {
      for (let x = 0; x < WORK_W; x += 1) {
        const idx = (y * WORK_W + x) * 4
        const r = data[idx]
        const g = data[idx + 1]
        const b = data[idx + 2]
        const lum = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255
        const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255
        const rowBias = y / (WORK_H - 1)
        const horizon = Math.max(0, (rowBias - 0.18) / 0.82)
        const centerBias = 1 - Math.abs(x / (WORK_W - 1) - 0.5) * 0.34
        let edge = 0
        if (x > 1 && y > 1) {
          const left = idx - 4
          const up = idx - WORK_W * 4
          const lumLeft = (data[left] * 0.2126 + data[left + 1] * 0.7152 + data[left + 2] * 0.0722) / 255
          const lumUp = (data[up] * 0.2126 + data[up + 1] * 0.7152 + data[up + 2] * 0.0722) / 255
          edge = clamp(Math.abs(lum - lumLeft) * 1.8 + Math.abs(lum - lumUp) * 1.8)
        }
        edges[y * WORK_W + x] = edge
        const close = clamp((horizon * 0.72 + sat * 0.14 + edge * 0.18 + (1 - lum) * 0.08) * centerBias * depthBoost)
        depth[y * WORK_W + x] = close
        total += close
        near = Math.max(near, close)
        far = Math.min(far, close)
      }
    }

    depthCanvas.width = WORK_W
    depthCanvas.height = WORK_H
    const out = dctx.createImageData(WORK_W, WORK_H)
    for (let i = 0; i < depth.length; i += 1) {
      const [r, g, b] = heat(depth[i])
      out.data[i * 4] = r
      out.data[i * 4 + 1] = g
      out.data[i * 4 + 2] = b
      out.data[i * 4 + 3] = 255
    }
    dctx.putImageData(out, 0, 0)

    const pts: Point[] = []
    for (let y = 0; y < WORK_H; y += density) {
      for (let x = 0; x < WORK_W; x += density) {
        const i = y * WORK_W + x
        const idx = i * 4
        const d = depth[i]
        if (edges[i] < 0.025 && (x + y) % (density * 3) !== 0) continue
        pts.push({
          x: x / WORK_W - 0.5,
          y: y / WORK_H - 0.5,
          z: 1 - d,
          depth: d,
          r: data[idx],
          g: data[idx + 1],
          b: data[idx + 2],
          edge: edges[i],
        })
      }
    }
    pointsRef.current = pts
    setStats({
      points: pts.length,
      near,
      far,
      avg: total / depth.length,
      resolution: `${sourceCanvas.width}×${sourceCanvas.height}`,
      source,
    })
    drawPointCloud(rotation)
    setStatus('Depth map and point cloud updated. Blue is farther away; red/yellow is closer.')
  }

  function drawPointCloud(yawDegrees = rotation) {
    const canvas = cloudCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const parent = canvas.parentElement
    const dpr = window.devicePixelRatio || 1
    const width = Math.max(420, parent?.clientWidth ?? 720)
    const height = Math.round(width * 0.62)
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#020815')
    bg.addColorStop(1, '#091e2a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const yaw = (yawDegrees / 180) * Math.PI
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    const pts = pointsRef.current
      .map((p) => {
        const px = p.x * 2.8
        const py = p.y * 1.8
        const pz = (p.z - 0.5) * 2.2
        const rx = px * cos - pz * sin
        const rz = px * sin + pz * cos + 2.85
        const scale = 420 / Math.max(0.4, rz)
        return {
          x: width / 2 + rx * scale,
          y: height / 2 + py * scale - p.depth * 70,
          z: rz,
          depth: p.depth,
          color: `rgb(${p.r}, ${p.g}, ${p.b})`,
          size: 1.2 + p.depth * 2.2 + p.edge * 3,
        }
      })
      .sort((a, b) => b.z - a.z)

    ctx.strokeStyle = 'rgba(255,255,255,.08)'
    ctx.lineWidth = 1
    for (let i = 0; i < 8; i += 1) {
      const y = height * (0.2 + i * 0.085)
      ctx.beginPath()
      ctx.moveTo(width * 0.13, y)
      ctx.lineTo(width * 0.87, y + Math.sin(yaw) * 32)
      ctx.stroke()
    }

    for (const p of pts) {
      ctx.globalAlpha = 0.78
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(4,10,22,.74)'
    drawRoundedRect(ctx, 18, 18, Math.min(520, width - 36), 74, 18)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '800 21px system-ui, sans-serif'
    ctx.fillText('Reconstructed point cloud', 38, 50)
    ctx.fillStyle = '#9df6ff'
    ctx.font = '500 14px system-ui, sans-serif'
    ctx.fillText(`${pts.length.toLocaleString()} sampled pixels projected using estimated depth`, 38, 74)
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        setCameraOn(true)
        setStatus('Camera is live. Frame something with foreground + background, then capture.')
      }
    } catch (error) {
      console.error(error)
      setStatus('Camera could not start. Use the photo upload button instead, or open this over HTTPS.')
    }
  }

  function captureFrame() {
    const video = videoRef.current
    const canvas = sourceCanvasRef.current
    if (!video || !canvas || video.videoWidth === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    analyzePhoto('Camera capture')
  }

  function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const img = new Image()
    img.onload = () => {
      const canvas = sourceCanvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const maxW = 1200
      const scale = Math.min(1, maxW / img.width)
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      analyzePhoto(file.name)
      URL.revokeObjectURL(img.src)
    }
    img.src = URL.createObjectURL(file)
  }

  useEffect(() => {
    analyzePhoto(stats.source)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depthBoost, density])

  return (
    <main className="app-shell">
      <section className="hero">
        <div className="kicker"><Sparkles size={16} /> Depth Anything V3 / ROS 2 idea playground</div>
        <h1>Depth Snapshot Lab</h1>
        <p>
          Take or upload a picture and watch a 2D image become a depth map and point cloud. This app is an educational browser
          simulation of the pipeline in the screenshot: camera image → monocular depth → metric depth image → PointCloud2.
        </p>
        <div className="hero-actions">
          <button onClick={startCamera}><Camera size={18} /> Start camera</button>
          <button onClick={captureFrame} disabled={!cameraOn}><Radar size={18} /> Capture frame</button>
          <label className="upload-button"><ImageUp size={18} /> Upload / take photo<input type="file" accept="image/*" capture="environment" onChange={loadFile} /></label>
        </div>
      </section>

      <section className="lab-grid">
        <div className="canvas-card source-card">
          <div className="card-title"><Camera size={18} /> 1. RGB camera frame</div>
          {cameraOn && <video ref={videoRef} className="camera-preview" playsInline muted />}
          {!cameraOn && <video ref={videoRef} className="hidden-video" playsInline muted />}
          <canvas ref={sourceCanvasRef} className="photo-canvas" />
        </div>
        <div className="canvas-card">
          <div className="card-title"><Layers3 size={18} /> 2. Estimated depth image</div>
          <canvas ref={depthCanvasRef} className="depth-canvas" />
          <div className="legend"><span>far</span><div></div><span>near</span></div>
        </div>
      </section>

      <section className="point-card">
        <div className="point-header">
          <div>
            <div className="card-title"><Box size={18} /> 3. Point cloud from pixels + depth</div>
            <p>{status}</p>
          </div>
          <div className="stat-grid">
            <span><b>{stats.points.toLocaleString()}</b> points</span>
            <span><b>{stats.avg.toFixed(2)}</b> avg depth</span>
            <span><b>{stats.resolution}</b> source</span>
          </div>
        </div>
        <canvas ref={cloudCanvasRef} className="cloud-canvas" />
        <div className="sliders">
          <label><Rotate3D size={16} /> rotate <input type="range" min="-65" max="65" value={rotation} onChange={(e) => setRotation(Number(e.target.value))} /></label>
          <label>sample density <input type="range" min="2" max="8" value={density} onChange={(e) => setDensity(Number(e.target.value))} /></label>
          <label>depth boost <input type="range" min="70" max="150" value={Math.round(depthBoost * 100)} onChange={(e) => setDepthBoost(Number(e.target.value) / 100)} /></label>
        </div>
      </section>

      <section className="explain-grid">
        <article>
          <Workflow size={22} />
          <h2>What the ROS 2 node does</h2>
          <p>
            In the real project, a robot subscribes to a camera image and camera calibration topic. Depth Anything V3 predicts a
            dense depth value for every pixel. The node publishes both a depth image and a <code>sensor_msgs/PointCloud2</code> cloud
            so navigation, mapping, and obstacle detection can reason about 3D space.
          </p>
        </article>
        <article>
          <Cpu size={22} />
          <h2>Why TensorRT matters</h2>
          <p>
            TensorRT compiles the neural network for NVIDIA GPUs. That cuts latency so a robot can estimate depth in real time instead
            of waiting on a slow model. Low latency is the difference between “nice visualization” and “usable robot perception.”
          </p>
        </article>
        <article>
          <Layers3 size={22} />
          <h2>What this app simulates</h2>
          <p>
            This page does not run Depth Anything V3 itself. It uses fast image heuristics — vertical position, edges, contrast, and color
            structure — to mimic the outputs so you can understand the data products from a normal phone photo.
          </p>
        </article>
      </section>
    </main>
  )
}

export default App
