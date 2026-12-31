// What a device is called: only its kind, read by the server from the browser.
export const DEVICE_KINDS = ['iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'Linux', 'Browser'] as const
export type DeviceKind = (typeof DEVICE_KINDS)[number]

export function deviceKindOf(userAgent: string): DeviceKind {
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/iPad/.test(userAgent)) return 'iPad'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Mac OS X/.test(userAgent)) return 'Mac'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/Linux/.test(userAgent)) return 'Linux'
  return 'Browser'
}
