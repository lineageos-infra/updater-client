import CryptoWorker from './CryptoService.worker.ts?worker'

export interface SignInfo {
  commonName: string | undefined
  countryName: string | undefined
  localityName: string | undefined
  organizationalUnitName: string | undefined
  organizationName: string | undefined
  stateOrProvinceName: string | undefined
  publicKeyFingerprint: string
  serialNumber: string
  validity: { notBefore: Date; notAfter: Date }
}

export type VerifyResult =
  | { status: boolean; msg: string; signInfo: SignInfo }
  | { status: false; msg: string; signInfo?: undefined }

export type CryptoRequest = { type: 'verify' | 'sha256'; blob: Blob }

export type CryptoResponse<T> = { ok: true; result: T } | { ok: false; error: string }

export default class CryptoService {
  private static run<T>(request: CryptoRequest, signal?: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'))
        return
      }
      const worker = new CryptoWorker()
      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort)
        worker.terminate()
      }
      const onAbort = () => {
        cleanup()
        reject(new DOMException('Aborted', 'AbortError'))
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      worker.onmessage = (event: MessageEvent<CryptoResponse<T>>) => {
        cleanup()
        if (event.data.ok) {
          resolve(event.data.result)
        } else {
          reject(new Error(event.data.error))
        }
      }
      worker.onerror = (event) => {
        cleanup()
        reject(new Error(event.message || 'Worker error'))
      }
      worker.postMessage(request)
    })
  }

  static verifyPackage(blob: Blob, signal?: AbortSignal): Promise<VerifyResult> {
    return this.run({ type: 'verify', blob }, signal)
  }

  static sha256(blob: Blob, signal?: AbortSignal): Promise<string> {
    return this.run({ type: 'sha256', blob }, signal)
  }
}
