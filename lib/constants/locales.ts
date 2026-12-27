/**
 * Locale + timezone catalogue used by the Region & Localization settings page.
 *
 * We deliberately curate this list rather than expose every IANA timezone
 * (450+) because:
 *   1. Most users only need their major city.
 *   2. Fewer options = lower decision friction during onboarding.
 *
 * Any IANA TZ id is still accepted by the API — the dropdown just defaults to
 * common ones. Users who type into a search box can pick any zone.
 */

export interface LocaleOption {
  /** BCP-47 tag — what we store + what Intl.* expects. */
  code: string;
  /** Native-language display name (so e.g. Japanese users see 日本語). */
  nativeName: string;
  /** English fallback for the picker UI. */
  englishName: string;
  /** Default flag emoji for visual scanning. */
  flag: string;
}

export const LOCALES: LocaleOption[] = [
  { code: "en-US",  nativeName: "English (US)",        englishName: "English (US)",        flag: "🇺🇸" },
  { code: "en-GB",  nativeName: "English (UK)",        englishName: "English (UK)",        flag: "🇬🇧" },
  { code: "en-AU",  nativeName: "English (Australia)", englishName: "English (Australia)", flag: "🇦🇺" },
  { code: "en-IN",  nativeName: "English (India)",     englishName: "English (India)",     flag: "🇮🇳" },
  { code: "en-MY",  nativeName: "English (Malaysia)",  englishName: "English (Malaysia)",  flag: "🇲🇾" },
  { code: "en-SG",  nativeName: "English (Singapore)", englishName: "English (Singapore)", flag: "🇸🇬" },
  { code: "zh-CN",  nativeName: "简体中文",              englishName: "Chinese (Simplified)", flag: "🇨🇳" },
  { code: "zh-TW",  nativeName: "繁體中文",              englishName: "Chinese (Traditional)", flag: "🇹🇼" },
  { code: "ja-JP",  nativeName: "日本語",                englishName: "Japanese",            flag: "🇯🇵" },
  { code: "ko-KR",  nativeName: "한국어",                 englishName: "Korean",              flag: "🇰🇷" },
  { code: "de-DE",  nativeName: "Deutsch",              englishName: "German",              flag: "🇩🇪" },
  { code: "fr-FR",  nativeName: "Français",             englishName: "French",              flag: "🇫🇷" },
  { code: "es-ES",  nativeName: "Español",              englishName: "Spanish (Spain)",     flag: "🇪🇸" },
  { code: "es-MX",  nativeName: "Español (México)",     englishName: "Spanish (Mexico)",    flag: "🇲🇽" },
  { code: "pt-BR",  nativeName: "Português (Brasil)",   englishName: "Portuguese (Brazil)", flag: "🇧🇷" },
  { code: "pt-PT",  nativeName: "Português (Portugal)", englishName: "Portuguese (Portugal)", flag: "🇵🇹" },
  { code: "it-IT",  nativeName: "Italiano",             englishName: "Italian",             flag: "🇮🇹" },
  { code: "nl-NL",  nativeName: "Nederlands",           englishName: "Dutch",               flag: "🇳🇱" },
  { code: "pl-PL",  nativeName: "Polski",               englishName: "Polish",              flag: "🇵🇱" },
  { code: "ru-RU",  nativeName: "Русский",              englishName: "Russian",             flag: "🇷🇺" },
  { code: "ar-SA",  nativeName: "العربية",                englishName: "Arabic (Saudi)",      flag: "🇸🇦" },
  { code: "tr-TR",  nativeName: "Türkçe",               englishName: "Turkish",             flag: "🇹🇷" },
  { code: "th-TH",  nativeName: "ไทย",                   englishName: "Thai",                flag: "🇹🇭" },
  { code: "vi-VN",  nativeName: "Tiếng Việt",            englishName: "Vietnamese",          flag: "🇻🇳" },
  { code: "id-ID",  nativeName: "Bahasa Indonesia",     englishName: "Indonesian",          flag: "🇮🇩" },
  { code: "ms-MY",  nativeName: "Bahasa Melayu",        englishName: "Malay",               flag: "🇲🇾" },
  { code: "tl-PH",  nativeName: "Filipino",             englishName: "Filipino",            flag: "🇵🇭" },
  { code: "hi-IN",  nativeName: "हिन्दी",                  englishName: "Hindi",               flag: "🇮🇳" },
];

/** Curated common timezones. Users can still enter any IANA id. */
export const COMMON_TIMEZONES: { id: string; label: string }[] = [
  { id: "UTC",                  label: "UTC (Coordinated Universal Time)" },
  // Americas
  { id: "America/New_York",     label: "New York (EST/EDT)" },
  { id: "America/Chicago",      label: "Chicago (CST/CDT)" },
  { id: "America/Denver",       label: "Denver (MST/MDT)" },
  { id: "America/Los_Angeles",  label: "Los Angeles (PST/PDT)" },
  { id: "America/Toronto",      label: "Toronto" },
  { id: "America/Vancouver",    label: "Vancouver" },
  { id: "America/Mexico_City",  label: "Mexico City" },
  { id: "America/Sao_Paulo",    label: "São Paulo (BRT)" },
  { id: "America/Argentina/Buenos_Aires", label: "Buenos Aires" },
  // Europe
  { id: "Europe/London",        label: "London (GMT/BST)" },
  { id: "Europe/Berlin",        label: "Berlin (CET/CEST)" },
  { id: "Europe/Paris",         label: "Paris (CET/CEST)" },
  { id: "Europe/Amsterdam",     label: "Amsterdam" },
  { id: "Europe/Madrid",        label: "Madrid" },
  { id: "Europe/Rome",          label: "Rome" },
  { id: "Europe/Stockholm",     label: "Stockholm" },
  { id: "Europe/Warsaw",        label: "Warsaw" },
  { id: "Europe/Moscow",        label: "Moscow (MSK)" },
  { id: "Europe/Istanbul",      label: "Istanbul" },
  // Middle East & Africa
  { id: "Asia/Dubai",           label: "Dubai (GST)" },
  { id: "Asia/Riyadh",          label: "Riyadh (AST)" },
  { id: "Africa/Cairo",         label: "Cairo" },
  { id: "Africa/Johannesburg",  label: "Johannesburg" },
  { id: "Africa/Lagos",         label: "Lagos" },
  // South Asia
  { id: "Asia/Kolkata",         label: "Kolkata / Mumbai / Delhi (IST)" },
  { id: "Asia/Karachi",         label: "Karachi (PKT)" },
  { id: "Asia/Dhaka",           label: "Dhaka" },
  // East Asia
  { id: "Asia/Shanghai",        label: "Shanghai / Beijing (CST)" },
  { id: "Asia/Hong_Kong",       label: "Hong Kong" },
  { id: "Asia/Taipei",          label: "Taipei" },
  { id: "Asia/Tokyo",           label: "Tokyo (JST)" },
  { id: "Asia/Seoul",           label: "Seoul (KST)" },
  // Southeast Asia
  { id: "Asia/Kuala_Lumpur",    label: "Kuala Lumpur (MYT)" },
  { id: "Asia/Singapore",       label: "Singapore (SGT)" },
  { id: "Asia/Bangkok",         label: "Bangkok" },
  { id: "Asia/Jakarta",         label: "Jakarta (WIB)" },
  { id: "Asia/Ho_Chi_Minh",     label: "Ho Chi Minh City" },
  { id: "Asia/Manila",          label: "Manila" },
  // Oceania
  { id: "Australia/Sydney",     label: "Sydney (AEST/AEDT)" },
  { id: "Australia/Melbourne",  label: "Melbourne" },
  { id: "Australia/Perth",      label: "Perth (AWST)" },
  { id: "Pacific/Auckland",     label: "Auckland (NZST/NZDT)" },
];

/** Common fiscal-year start months by jurisdiction. */
export const FISCAL_YEAR_PRESETS: { value: number; label: string; countries: string }[] = [
  { value: 1,  label: "January (Calendar year)", countries: "MY, SG, CN, KR, TW, HK, BR, RU, most LATAM" },
  { value: 4,  label: "April",                    countries: "UK, JP, IN, ZA, NZ, HK (govt)" },
  { value: 7,  label: "July",                     countries: "AU, EG, PK, BD" },
  { value: 10, label: "October",                  countries: "US Federal Government, TH" },
];
