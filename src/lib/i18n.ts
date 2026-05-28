// Language detection utility for mobile app.
// Falls back to 'en' — geolocation is optional and best-effort.
export async function detectLanguageFromLocation(): Promise<string> {
  try {
    const res = await fetch('/api/geolocation');
    if (!res.ok) return 'en';
    const data = await res.json();
    return getLanguageFromCountry(data?.country || '') || 'en';
  } catch {
    return 'en';
  }
}

// Map ISO country codes to language codes.
export function getLanguageFromCountry(country: string): string {
  const map: Record<string, string> = {
    US: 'en', GB: 'en', AU: 'en', CA: 'en', NZ: 'en', IE: 'en',
    ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es',
    FR: 'fr', BE: 'fr', CH: 'fr',
    DE: 'de', AT: 'de',
    PT: 'pt', BR: 'pt',
    CN: 'zh', TW: 'zh', HK: 'zh',
    JP: 'ja',
    KR: 'ko',
    SA: 'ar', AE: 'ar', EG: 'ar',
    IN: 'hi',
    PK: 'ur',
    RU: 'ru',
    RO: 'ro',
    TZ: 'sw', KE: 'sw',
  };
  return map[country?.toUpperCase()] || 'en';
}
