export function SchoolIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 10.5 12 5l9 5.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M5.5 11.2V18h13V11.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 5v3.2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="9.4" r="1.1" fill="currentColor" />
      <path d="M4 18.8h16" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.2 14.2h3.6V18h-3.6z" fill="currentColor" />
    </svg>
  );
}

export function BuildingIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 20V6.5A1.5 1.5 0 0 1 6.5 5h7A1.5 1.5 0 0 1 15 6.5V20"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M15 10h3.5A1.5 1.5 0 0 1 20 11.5V20" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 20h16" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 8.5h2M8 11.5h2M8 14.5h2M12 8.5h1.5M12 11.5h1.5M12 14.5h1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M17.2 13h1.4M17.2 16h1.4" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
