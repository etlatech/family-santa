export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="10" fill="#1F4E3D" />
      <path d="M16 6.2l2.2 5.6 6 .5-4.6 3.8 1.5 5.8L16 18.8l-5.1 3.1 1.5-5.8-4.6-3.8 6-.5L16 6.2z" fill="#E7D3A1" />
    </svg>
  )
}
