import { useCallback, useEffect, useRef, useState } from 'react'
import { HiOutlineX, HiOutlineRefresh, HiOutlinePhotograph } from 'react-icons/hi'
import Modal from '../Modal.jsx'

const WHY = {
  NotAllowedError: 'Camera ki ijazat nahi mili. Browser mein address ke saath wale camera icon par click kar ke Allow karein, phir dobara koshish karein.',
  NotFoundError: 'Is device mein camera nahi mila.',
  NotReadableError: 'Camera kisi aur app (jaise Zoom) mein chal raha hai. Usay band karein, phir dobara koshish karein.',
  insecure: 'Camera sirf https wali website par chalta hai.',
}

// Live camera inside the page. The browser asks the user for permission the first time.
function Camera({ onPhoto, onClose, onGallery }) {
  const videoRef = useRef(null)
  const [cameras, setCameras] = useState([])
  const [cameraId, setCameraId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(() => (navigator.mediaDevices?.getUserMedia ? '' : WHY.insecure))

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) return undefined
    let stream
    let closed = false
    const size = { width: { ideal: 1920 }, height: { ideal: 1080 } }
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: cameraId ? { deviceId: { exact: cameraId }, ...size } : { facingMode: { ideal: 'environment' }, ...size } })
      .then(async (s) => {
        stream = s
        if (closed) { s.getTracks().forEach((t) => t.stop()); return }
        if (videoRef.current) videoRef.current.srcObject = s
        const all = await navigator.mediaDevices.enumerateDevices()
        if (!closed) setCameras(all.filter((d) => d.kind === 'videoinput'))
      })
      .catch((e) => { if (!closed) setError(WHY[e.name] || 'Camera nahi khul raha. Dobara koshish karein.') })
    // Closing the window must also turn the camera light off
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [cameraId, attempt])

  const restart = () => { setError(''); setReady(false); setAttempt((n) => n + 1) }

  const nextCamera = () => {
    const current = cameraId || videoRef.current?.srcObject?.getVideoTracks()[0]?.getSettings().deviceId
    const next = cameras[(cameras.findIndex((c) => c.deviceId === current) + 1) % cameras.length]
    setReady(false)
    setCameraId(next.deviceId)
  }

  const take = () => {
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob((blob) => blob && onPhoto(blob), 'image/jpeg', 0.92)
  }

  return (
    <>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gv-border">
        <h2 className="font-black text-gv-text">Fasal ki photo khenchein</h2>
        <button type="button" onClick={onClose} aria-label="Close camera" className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
      </div>
      {error ? (
        <div className="p-6 text-center space-y-4">
          <p role="alert" className="text-sm font-semibold text-red-700 leading-relaxed">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {error !== WHY.insecure && <button type="button" onClick={restart} className="px-5 py-2.5 rounded-xl bg-gv-primary text-white text-sm font-bold">Dobara koshish karein</button>}
            <button type="button" onClick={onGallery} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gv-border text-sm font-bold text-gv-text"><HiOutlinePhotograph className="w-5 h-5" />Photo chunein</button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative bg-black aspect-[4/3] max-h-[60vh] w-full">
            <video ref={videoRef} autoPlay playsInline muted onLoadedData={() => setReady(true)} className="w-full h-full object-contain" />
            {!ready && <p role="status" className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white">Camera khul raha hai... Browser pooche to Allow dabayein.</p>}
          </div>
          <div className="p-4 space-y-3">
            <p className="text-center text-sm text-gv-muted">Pattay ko qareeb aur saaf rakhein, phir button dabayein.</p>
            <div className="flex gap-2">
              <button type="button" onClick={take} disabled={!ready} className="flex-1 py-3 rounded-xl bg-gv-primary text-white font-bold hover:bg-gv-primary-dark transition disabled:opacity-50">Photo khenchein</button>
              {cameras.length > 1 && <button type="button" onClick={nextCamera} disabled={!ready} aria-label="Change camera" title="Change camera" className="px-4 rounded-xl border border-gv-border text-gv-primary hover:bg-gv-bg disabled:opacity-50"><HiOutlineRefresh className="w-6 h-6" /></button>}
            </div>
          </div>
        </>
      )}
    </>
  )
}

export default function CameraModal({ open, onPhoto, onClose, onGallery }) {
  const close = useCallback(() => onClose(), [onClose])
  return <Modal open={open} onClose={close} size="md">{open && <Camera onPhoto={onPhoto} onClose={close} onGallery={onGallery} />}</Modal>
}
