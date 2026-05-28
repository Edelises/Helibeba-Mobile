// Shared types for the Baby Names feature.
// Mirrors iOS BabyNameEntry struct (defined in BebaListView.swift).

export interface BabyNameEntry {
  id: number;
  name: string;
  gender: string;            // "Male" | "Female" | "Unisex" (DB casing)
  country?: string | null;
  origin?: string | null;
  meaning?: string | null;
  pronunciation?: string | null;
}

export type CubeMode = 'idle' | 'generating' | 'revealed';

// Gender → color (matches iOS genderColor)
export function genderDotColor(g?: string | null): string {
  switch ((g || '').toLowerCase()) {
    case 'male':   return '#5B8DEF';
    case 'female': return '#F28C82';
    case 'unisex': return '#A5C9A4';
    default:       return 'rgba(74,44,42,0.5)';
  }
}

// Cube gradient per gender (matches iOS cubeGradient — web exact colors)
export function cubeGradient(g?: string | null): [string, string] {
  switch ((g || '').toLowerCase()) {
    case 'male':   return ['#A2D2FF', '#BDE0FE'];
    case 'female': return ['#F28C82', '#F5CAC3'];
    case 'unisex': return ['#C1FFD7', '#80ED99'];
    default:       return ['#F28C82', '#F5A623'];
  }
}

// Gender icon (matches iOS genderIcon)
export function genderIconFor(g?: string | null): string {
  switch ((g || '').toLowerCase()) {
    case 'male':   return '👦';
    case 'female': return '👧';
    default:       return '🌟';
  }
}
