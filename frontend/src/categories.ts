export type Category = { key: string; label: string; icon: string };

export const CATEGORIES: Category[] = [
  { key: "audio", label: "Som", icon: "speaker" },
  { key: "mic", label: "Microfones", icon: "microphone" },
  { key: "mixer", label: "Mesas", icon: "tune-vertical" },
  { key: "light", label: "Luz", icon: "spotlight-beam" },
  { key: "led", label: "Painel LED", icon: "television" },
  { key: "cable", label: "Cabos", icon: "cable-data" },
  { key: "structure", label: "Estrutura", icon: "ladder" },
  { key: "power", label: "Energia", icon: "flash" },
  { key: "case", label: "Cases", icon: "briefcase" },
  { key: "other", label: "Outros", icon: "package-variant-closed" },
];

export const catOf = (key?: string) => CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1];
