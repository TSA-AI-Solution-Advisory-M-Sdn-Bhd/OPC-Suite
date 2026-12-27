export interface CountryInfo {
  code: string;
  name: string;
  currency: string;
  currencyName: string;
  currencySymbol: string;
  phoneCode: string;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
}

export const COUNTRIES: CountryInfo[] = [
  { code: "MY", name: "Malaysia", currency: "MYR", currencyName: "Malaysian Ringgit", currencySymbol: "RM", phoneCode: "+60" },
  { code: "SG", name: "Singapore", currency: "SGD", currencyName: "Singapore Dollar", currencySymbol: "S$", phoneCode: "+65" },
  { code: "US", name: "United States", currency: "USD", currencyName: "US Dollar", currencySymbol: "$", phoneCode: "+1" },
  { code: "GB", name: "United Kingdom", currency: "GBP", currencyName: "British Pound", currencySymbol: "£", phoneCode: "+44" },
  { code: "AU", name: "Australia", currency: "AUD", currencyName: "Australian Dollar", currencySymbol: "A$", phoneCode: "+61" },
  { code: "CA", name: "Canada", currency: "CAD", currencyName: "Canadian Dollar", currencySymbol: "C$", phoneCode: "+1" },
  { code: "CN", name: "China", currency: "CNY", currencyName: "Chinese Yuan", currencySymbol: "¥", phoneCode: "+86" },
  { code: "JP", name: "Japan", currency: "JPY", currencyName: "Japanese Yen", currencySymbol: "¥", phoneCode: "+81" },
  { code: "KR", name: "South Korea", currency: "KRW", currencyName: "Korean Won", currencySymbol: "₩", phoneCode: "+82" },
  { code: "IN", name: "India", currency: "INR", currencyName: "Indian Rupee", currencySymbol: "₹", phoneCode: "+91" },
  { code: "ID", name: "Indonesia", currency: "IDR", currencyName: "Indonesian Rupiah", currencySymbol: "Rp", phoneCode: "+62" },
  { code: "TH", name: "Thailand", currency: "THB", currencyName: "Thai Baht", currencySymbol: "฿", phoneCode: "+66" },
  { code: "VN", name: "Vietnam", currency: "VND", currencyName: "Vietnamese Dong", currencySymbol: "₫", phoneCode: "+84" },
  { code: "PH", name: "Philippines", currency: "PHP", currencyName: "Philippine Peso", currencySymbol: "₱", phoneCode: "+63" },
  { code: "TW", name: "Taiwan", currency: "TWD", currencyName: "New Taiwan Dollar", currencySymbol: "NT$", phoneCode: "+886" },
  { code: "HK", name: "Hong Kong", currency: "HKD", currencyName: "Hong Kong Dollar", currencySymbol: "HK$", phoneCode: "+852" },
  { code: "MO", name: "Macau", currency: "MOP", currencyName: "Macanese Pataca", currencySymbol: "MOP$", phoneCode: "+853" },
  { code: "NZ", name: "New Zealand", currency: "NZD", currencyName: "New Zealand Dollar", currencySymbol: "NZ$", phoneCode: "+64" },
  { code: "DE", name: "Germany", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+49" },
  { code: "FR", name: "France", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+33" },
  { code: "IT", name: "Italy", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+39" },
  { code: "ES", name: "Spain", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+34" },
  { code: "NL", name: "Netherlands", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+31" },
  { code: "BE", name: "Belgium", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+32" },
  { code: "AT", name: "Austria", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+43" },
  { code: "PT", name: "Portugal", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+351" },
  { code: "IE", name: "Ireland", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+353" },
  { code: "FI", name: "Finland", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+358" },
  { code: "GR", name: "Greece", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+30" },
  { code: "CH", name: "Switzerland", currency: "CHF", currencyName: "Swiss Franc", currencySymbol: "CHF", phoneCode: "+41" },
  { code: "SE", name: "Sweden", currency: "SEK", currencyName: "Swedish Krona", currencySymbol: "kr", phoneCode: "+46" },
  { code: "NO", name: "Norway", currency: "NOK", currencyName: "Norwegian Krone", currencySymbol: "kr", phoneCode: "+47" },
  { code: "DK", name: "Denmark", currency: "DKK", currencyName: "Danish Krone", currencySymbol: "kr", phoneCode: "+45" },
  { code: "PL", name: "Poland", currency: "PLN", currencyName: "Polish Zloty", currencySymbol: "zł", phoneCode: "+48" },
  { code: "CZ", name: "Czech Republic", currency: "CZK", currencyName: "Czech Koruna", currencySymbol: "Kč", phoneCode: "+420" },
  { code: "HU", name: "Hungary", currency: "HUF", currencyName: "Hungarian Forint", currencySymbol: "Ft", phoneCode: "+36" },
  { code: "RO", name: "Romania", currency: "RON", currencyName: "Romanian Leu", currencySymbol: "lei", phoneCode: "+40" },
  { code: "BG", name: "Bulgaria", currency: "BGN", currencyName: "Bulgarian Lev", currencySymbol: "лв", phoneCode: "+359" },
  { code: "HR", name: "Croatia", currency: "EUR", currencyName: "Euro", currencySymbol: "€", phoneCode: "+385" },
  { code: "RU", name: "Russia", currency: "RUB", currencyName: "Russian Ruble", currencySymbol: "₽", phoneCode: "+7" },
  { code: "TR", name: "Turkey", currency: "TRY", currencyName: "Turkish Lira", currencySymbol: "₺", phoneCode: "+90" },
  { code: "AE", name: "United Arab Emirates", currency: "AED", currencyName: "UAE Dirham", currencySymbol: "د.إ", phoneCode: "+971" },
  { code: "SA", name: "Saudi Arabia", currency: "SAR", currencyName: "Saudi Riyal", currencySymbol: "﷼", phoneCode: "+966" },
  { code: "QA", name: "Qatar", currency: "QAR", currencyName: "Qatari Riyal", currencySymbol: "﷼", phoneCode: "+974" },
  { code: "KW", name: "Kuwait", currency: "KWD", currencyName: "Kuwaiti Dinar", currencySymbol: "د.ك", phoneCode: "+965" },
  { code: "BH", name: "Bahrain", currency: "BHD", currencyName: "Bahraini Dinar", currencySymbol: "BD", phoneCode: "+973" },
  { code: "OM", name: "Oman", currency: "OMR", currencyName: "Omani Rial", currencySymbol: "﷼", phoneCode: "+968" },
  { code: "IL", name: "Israel", currency: "ILS", currencyName: "Israeli Shekel", currencySymbol: "₪", phoneCode: "+972" },
  { code: "ZA", name: "South Africa", currency: "ZAR", currencyName: "South African Rand", currencySymbol: "R", phoneCode: "+27" },
  { code: "NG", name: "Nigeria", currency: "NGN", currencyName: "Nigerian Naira", currencySymbol: "₦", phoneCode: "+234" },
  { code: "KE", name: "Kenya", currency: "KES", currencyName: "Kenyan Shilling", currencySymbol: "KSh", phoneCode: "+254" },
  { code: "EG", name: "Egypt", currency: "EGP", currencyName: "Egyptian Pound", currencySymbol: "E£", phoneCode: "+20" },
  { code: "GH", name: "Ghana", currency: "GHS", currencyName: "Ghanaian Cedi", currencySymbol: "₵", phoneCode: "+233" },
  { code: "BR", name: "Brazil", currency: "BRL", currencyName: "Brazilian Real", currencySymbol: "R$", phoneCode: "+55" },
  { code: "MX", name: "Mexico", currency: "MXN", currencyName: "Mexican Peso", currencySymbol: "Mex$", phoneCode: "+52" },
  { code: "AR", name: "Argentina", currency: "ARS", currencyName: "Argentine Peso", currencySymbol: "AR$", phoneCode: "+54" },
  { code: "CL", name: "Chile", currency: "CLP", currencyName: "Chilean Peso", currencySymbol: "CL$", phoneCode: "+56" },
  { code: "CO", name: "Colombia", currency: "COP", currencyName: "Colombian Peso", currencySymbol: "COL$", phoneCode: "+57" },
  { code: "PE", name: "Peru", currency: "PEN", currencyName: "Peruvian Sol", currencySymbol: "S/.", phoneCode: "+51" },
  { code: "BD", name: "Bangladesh", currency: "BDT", currencyName: "Bangladeshi Taka", currencySymbol: "৳", phoneCode: "+880" },
  { code: "PK", name: "Pakistan", currency: "PKR", currencyName: "Pakistani Rupee", currencySymbol: "₨", phoneCode: "+92" },
  { code: "LK", name: "Sri Lanka", currency: "LKR", currencyName: "Sri Lankan Rupee", currencySymbol: "Rs", phoneCode: "+94" },
  { code: "MM", name: "Myanmar", currency: "MMK", currencyName: "Myanmar Kyat", currencySymbol: "K", phoneCode: "+95" },
  { code: "KH", name: "Cambodia", currency: "KHR", currencyName: "Cambodian Riel", currencySymbol: "៛", phoneCode: "+855" },
  { code: "LA", name: "Laos", currency: "LAK", currencyName: "Lao Kip", currencySymbol: "₭", phoneCode: "+856" },
  { code: "BN", name: "Brunei", currency: "BND", currencyName: "Brunei Dollar", currencySymbol: "B$", phoneCode: "+673" },
];

export const COUNTRY_MAP: Record<string, CountryInfo> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c])
);

export const ALL_CURRENCIES: CurrencyInfo[] = Array.from(
  new Map(
    COUNTRIES.map((c) => [c.currency, { code: c.currency, name: c.currencyName, symbol: c.currencySymbol }])
  ).values()
).sort((a, b) => a.code.localeCompare(b.code));

export function getCurrencyForCountry(countryCode: string): string {
  return COUNTRY_MAP[countryCode]?.currency ?? "USD";
}
