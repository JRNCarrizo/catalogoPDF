export function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace('#', '')
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((char) => char + char)
          .join('')
      : cleaned
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [114, 47, 55]
  const value = Number.parseInt(full, 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function normalizeHex(input: string, fallback: string): string {
  const withHash = input.trim().startsWith('#') ? input.trim() : `#${input.trim()}`
  return /^#[0-9a-fA-F]{6}$/.test(withHash) ? withHash.toUpperCase() : fallback
}

export function mixHex(hex: string, target: string, weight: number): string {
  const from = hexToRgb(hex)
  const to = hexToRgb(target)
  const mixed = from.map((channel, index) => Math.round(channel + (to[index] - channel) * weight))
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

export function luminance(hex: string): number {
  const channels = hexToRgb(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function onColor(hex: string): string {
  return luminance(hex) > 0.42 ? '#241816' : '#FFFFFF'
}

export function sidebarColor(hex: string): string {
  let amount = 0.42
  let color = mixHex(hex, '#120A0C', amount)
  while (luminance(color) > 0.08 && amount < 0.94) {
    amount += 0.08
    color = mixHex(hex, '#120A0C', amount)
  }
  return color
}

export function softColor(hex: string): string {
  return mixHex(hex, '#FFFFFF', 0.9)
}
