import { CaretDown } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { addCapture, type Capture } from './db'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type CaptureSettings } from './captureSettings'
import { nombre } from './format'
import { Erreur } from './ui'

type Props = { tomeId: string; onCaptured: (c: Capture) => void }

const SAMPLE_W = 64
const SAMPLE_H = 48
const TICK_MS = 100
const JPEG_QUALITY = 0.9

export default function CaptureView({ tomeId, onCaptured }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [diff, setDiff] = useState(0)
  const [armed, setArmed] = useState(false)
  const [auto, setAuto] = useState(true)
  const [settings, setSettings] = useState<CaptureSettings>(loadSettings)

  // The motion loop reads these on every frame without restarting
  const autoRef = useRef(auto)
  const settingsRef = useRef(settings)
  const onCapturedRef = useRef(onCaptured)
  useEffect(() => {
    autoRef.current = auto
    settingsRef.current = settings
    onCapturedRef.current = onCaptured
  })

  const audioRef = useRef<AudioContext | null>(null)
  const busyRef = useRef(false)
  const captureRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    captureRef.current = async () => {
      const video = videoRef.current
      if (!video || busyRef.current) return
      busyRef.current = true
      try {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        canvas.getContext('2d')!.drawImage(video, 0, 0)
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', JPEG_QUALITY))
        if (!blob) throw new Error('Encodage JPEG impossible')
        const capture = await addCapture(tomeId, blob, canvas.width, canvas.height)
        beep(audioRef.current)
        onCapturedRef.current(capture)
      } catch (err) {
        setError(`Capture échouée : ${(err as Error).message}`)
      } finally {
        busyRef.current = false
      }
    }
  })

  useEffect(() => {
    if (!running) return
    const video = videoRef.current!
    let stream: MediaStream | undefined
    let wakeLock: WakeLockSentinel | undefined
    let raf = 0
    let cancelled = false

    const sample = document.createElement('canvas')
    sample.width = SAMPLE_W
    sample.height = SAMPLE_H
    const ctx = sample.getContext('2d', { willReadFrequently: true })!
    let prev: Float32Array | null = null
    let lastTick = 0
    let stillSince = 0
    let isArmed = false

    function tick(t: number) {
      raf = requestAnimationFrame(tick)
      if (t - lastTick < TICK_MS || video.readyState < 2) return
      lastTick = t
      ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H)
      const data = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data
      const gray = new Float32Array(SAMPLE_W * SAMPLE_H)
      for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3
      if (!prev) {
        prev = gray
        return
      }
      let sum = 0
      for (let i = 0; i < gray.length; i++) sum += Math.abs(gray[i] - prev[i])
      prev = gray
      const d = sum / gray.length
      setDiff(d)

      // Capture only after a real movement followed by a still pause, then lock until the next
      // movement: a long pause on the same double page never yields a duplicate
      const s = settingsRef.current
      if (d > s.seuilMouvement) {
        isArmed = true
        stillSince = 0
      } else if (d >= s.seuilStable) {
        stillSince = 0
      } else {
        if (!stillSince) stillSince = t
        if (autoRef.current && isArmed && t - stillSince >= s.stableMs) {
          isArmed = false
          captureRef.current()
        }
      }
      setArmed(isArmed)
    }

    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 4096 }, height: { ideal: 3072 } },
        })
        if (cancelled) return stream.getTracks().forEach((tr) => tr.stop())
        video.srcObject = stream
        await video.play()
        // Screen sleep would cut the camera mid-book; best effort, not supported everywhere
        wakeLock = await navigator.wakeLock?.request('screen').catch(() => undefined)
        raf = requestAnimationFrame(tick)
      } catch (err) {
        setError(`Caméra indisponible : ${(err as Error).message}`)
        setRunning(false)
      }
    })()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((tr) => tr.stop())
      wakeLock?.release().catch(() => {})
    }
  }, [running])

  function start() {
    // iOS only allows audio once a user gesture has created the context
    audioRef.current ??= new AudioContext()
    setError('')
    setRunning(true)
  }

  function updateSettings(patch: Partial<CaptureSettings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
  }

  const champ = (label: string, cle: keyof CaptureSettings, step: number) => (
    <label className="y-fieldset">
      <span className="y-label">{label}</span>
      <input
        className="y-field y-field--num"
        type="number"
        inputMode="decimal"
        step={step}
        value={settings[cle]}
        onChange={(e) => updateSettings({ [cle]: Number(e.target.value) })}
      />
    </label>
  )

  return (
    <>
      <div className="viewer">
        <video ref={videoRef} playsInline muted />
        {running && <div className="crease" />}
        {!running && (
          <button className="y-btn y-btn--l viewer-start" onClick={start}>
            Démarrer la caméra
          </button>
        )}
      </div>

      {running && (
        <div className="y-card hero">
          <div className="capture-controls">
            <label className="bascule">
              <input type="checkbox" className="y-switch" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              Capture auto
            </label>
            <button className="y-btn y-btn--l" onClick={() => setRunning(false)}>
              Arrêter
            </button>
            <button className="y-btn y-btn--ink y-btn--l" onClick={() => captureRef.current()}>
              Capturer
            </button>
          </div>
          <div
            className={`y-gauge direct ${diff < settings.seuilStable ? '' : 'y-gauge--half'}`}
            style={{ '--value': `${Math.min(100, (diff / 25) * 100)}%` } as CSSProperties}
          >
            <i />
          </div>
          <div className="y-gauge-meta">
            <span>Mouvement {nombre(diff, 1)}</span>
            <span>{armed ? 'Prêt à capturer' : 'En attente de mouvement'}</span>
          </div>
        </div>
      )}
      {error && <Erreur>{error}</Erreur>}

      <details className="y-card repli">
        <summary>
          Réglages de capture
          <CaretDown weight="light" aria-hidden />
        </summary>
        <div className="repli-corps">
          <div className="reglages">
            {champ('Seuil mouvement', 'seuilMouvement', 1)}
            {champ('Seuil stable', 'seuilStable', 0.5)}
            {champ('Stable (ms)', 'stableMs', 100)}
          </div>
          <p className="y-hint">
            Mouvement actuel : {running ? nombre(diff, 1) : '—'}. Au repos, il doit rester sous le seuil stable ; en
            tournant une page, il doit dépasser le seuil mouvement.
          </p>
          <div className="actions">
            <button
              className="y-link"
              onClick={() => {
                setSettings(DEFAULT_SETTINGS)
                saveSettings(DEFAULT_SETTINGS)
              }}
            >
              Valeurs par défaut
            </button>
          </div>
        </div>
      </details>
    </>
  )
}

function beep(audio: AudioContext | null) {
  if (!audio) return
  const osc = audio.createOscillator()
  osc.connect(audio.destination)
  osc.frequency.value = 880
  osc.start()
  osc.stop(audio.currentTime + 0.08)
}
