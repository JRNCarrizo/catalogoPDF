interface IconProps {
  name: 'home' | 'stock' | 'catalog' | 'settings'
}

export function Icon({ name }: IconProps) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true
  }
  if (name === 'home') {
    return (
      <svg {...common}>
        <path d="M4 11.5 12 4l8 7.5" />
        <path d="M7 10.5V20h10v-9.5" />
      </svg>
    )
  }
  if (name === 'stock') {
    return (
      <svg {...common}>
        <path d="M10 3h4" />
        <path d="M11 3c0 2.2-.8 3.2-.8 4.2 0 .4.2.8.2 1.3C8.6 9.2 7 11 7 13.4 7 16.5 9.2 19 12 19s5-2.5 5-5.6c0-2.4-1.6-4.2-3.4-4.9.1-.5.2-.9.2-1.3C13.8 6.2 13 5.2 13 3" />
      </svg>
    )
  }
  if (name === 'catalog') {
    return (
      <svg {...common}>
        <path d="M7 3.5h8.5L19 7v13.5H7z" />
        <path d="M15.5 3.5V7H19" />
        <path d="M9.5 12h5" />
        <path d="M9.5 15.5h5" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
    </svg>
  )
}
