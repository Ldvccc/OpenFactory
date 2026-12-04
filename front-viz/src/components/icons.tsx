// Icônes au trait, cohérentes avec le site vitrine (SVG en ligne, aucune dépendance).

type P = { className?: string };
const base = (className = "size-4") => ({
  className,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const IconFactory = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 21V10l6 3V10l6 3V6l6 3v12z" />
    <path d="M7 17h2M12 17h2M17 17h2" />
  </svg>
);
export const IconGauge = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 15a8 8 0 1 1 16 0" />
    <path d="M12 15l4-5" />
  </svg>
);
export const IconCar = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 16v-4l2-5h12l2 5v4" />
    <path d="M3 16h18M7 19a1.5 1.5 0 1 0 0-3M17 19a1.5 1.5 0 1 0 0-3" />
  </svg>
);
export const IconClock = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l3 2" />
  </svg>
);
export const IconAlert = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4M12 17h.01" />
  </svg>
);
export const IconEuro = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M17 6a7 7 0 1 0 0 12" />
    <path d="M4 10h9M4 14h9" />
  </svg>
);
export const IconChart = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 19h16" />
    <path d="M5 15l4-4 3 3 6-7" />
  </svg>
);
export const IconCpu = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="6" y="6" width="12" height="12" />
    <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
  </svg>
);
export const IconMarket = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 17l6-6 4 4 8-8" />
    <path d="M15 7h6v6" />
  </svg>
);
export const IconHeart = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 12h4l2-5 4 10 2-5h6" />
  </svg>
);
export const IconCrown = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 18h16M4 8l4 4 4-7 4 7 4-4-2 10H6z" />
  </svg>
);
export const IconRadio = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="5" y="9" width="14" height="11" />
    <path d="M9 4l7 5M9 14h.01M14 13h3M14 16h3" />
  </svg>
);
export const IconChevronRight = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);
export const IconChevronDown = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const IconX = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconExpand = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);
export const IconTarget = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const IconPanel = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3" y="4" width="18" height="16" />
    <path d="M15 4v16" />
  </svg>
);
export const IconBuilding = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 21h18M5 21V9l7-5 7 5v12" />
    <path d="M9 21v-6h6v6" />
  </svg>
);
export const IconArrowRight = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
