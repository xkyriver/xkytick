// Pairing QR: the parent's screen shows the temporary code as a QR; the
// child's installed app reads it with the camera (or the code is typed).

import qrcode from 'qrcode-generator'
import jsQR from 'jsqr'

export function qrSvg(text: string): string {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true })
}

/** The code inside a scanned value: either the bare code or a pairing link. */
export function codeFrom(value: string): string | null {
  const m = /[?&]code=([A-Za-z0-9-]+)/.exec(value)
  const raw = (m ? m[1] : value).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return raw.length >= 6 && raw.length <= 12 ? raw : null
}

export async function scan(video: HTMLVideoElement, signal: AbortSignal): Promise<string | null> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
  video.srcObject = stream
  video.setAttribute('playsinline', 'true')
  await video.play()
  const canvas = document.createElement('canvas')
  const c2d = canvas.getContext('2d', { willReadFrequently: true })!
  try {
    while (!signal.aborted) {
      await new Promise((r) => setTimeout(r, 200))
      if (!video.videoWidth) continue
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      c2d.drawImage(video, 0, 0)
      const img = c2d.getImageData(0, 0, canvas.width, canvas.height)
      const found = jsQR(img.data, img.width, img.height)
      const code = found ? codeFrom(found.data) : null
      if (code) return code
    }
    return null
  } finally {
    stream.getTracks().forEach((tr) => tr.stop())
    video.srcObject = null
  }
}
