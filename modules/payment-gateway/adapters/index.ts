/**
 * Payment gateways a user can configure in Settings → Payment Gateway.
 * Only their metadata is used today: none of them has a live integration yet.
 */

export interface GatewayCredentialField {
  key: string;
  label: string;
  type: "text" | "password" | "select";
  placeholder?: string;
  required: boolean;
  options?: { value: string; label: string }[];
}

export interface PaymentGatewayInfo {
  id: string;
  name: string;
  logo?: string;
  countries: string[];
  supported_currencies: string[];
  supported_methods: string[];
  credential_fields: GatewayCredentialField[];
  website: string;
  description: string;
}

const GATEWAYS: PaymentGatewayInfo[] = [
  {
    id: "stripe",
    name: "Stripe",
    countries: ["GLOBAL"],
    supported_currencies: [
      "USD", "EUR", "GBP", "MYR", "SGD", "AUD", "JPY", "INR", "THB", "IDR", "PHP", "VND", "KRW",
      "AED", "SAR", "BRL", "MXN", "CAD", "NZD", "ZAR", "NGN", "KES", "EGP", "HKD", "TWD",
    ],
    supported_methods: ["card", "ewallet", "bank_transfer"],
    credential_fields: [
      { key: "secret_key", label: "Secret Key", type: "password", placeholder: "sk_live_...", required: true },
      { key: "publishable_key", label: "Publishable Key", type: "text", placeholder: "pk_live_...", required: true },
      { key: "webhook_secret", label: "Webhook Secret", type: "password", placeholder: "whsec_...", required: false },
    ],
    website: "https://stripe.com",
    description: "Global payment platform — cards, wallets, bank transfers in 135+ currencies",
  },
  {
    id: "paypal",
    name: "PayPal",
    countries: ["GLOBAL"],
    supported_currencies: [
      "USD", "EUR", "GBP", "AUD", "CAD", "JPY", "SGD", "HKD", "MXN", "BRL", "INR", "NZD", "THB",
      "PHP",
    ],
    supported_methods: ["ewallet", "card"],
    credential_fields: [
      { key: "client_id", label: "Client ID", type: "text", required: true },
      { key: "client_secret", label: "Client Secret", type: "password", required: true },
      {
        key: "environment",
        label: "Environment",
        type: "select",
        required: true,
        options: [
          { value: "sandbox", label: "Sandbox" },
          { value: "production", label: "Production" },
        ],
      },
    ],
    website: "https://www.paypal.com",
    description: "World's most widely accepted online payment method",
  },
  {
    id: "ipay88",
    name: "iPay88",
    countries: ["MY", "PH", "ID", "TH", "SG"],
    supported_currencies: ["MYR", "PHP", "IDR", "THB", "SGD"],
    supported_methods: ["card", "ewallet", "bank_transfer"],
    credential_fields: [
      { key: "merchant_code", label: "Merchant Code", type: "text", required: true },
      { key: "merchant_key", label: "Merchant Key", type: "password", required: true },
    ],
    website: "https://www.ipay88.com",
    description: "Southeast Asia's leading payment gateway — FPX, cards, e-wallets",
  },
  {
    id: "billplz",
    name: "Billplz",
    countries: ["MY"],
    supported_currencies: ["MYR"],
    supported_methods: ["bank_transfer", "card"],
    credential_fields: [
      { key: "api_key", label: "API Key", type: "password", required: true },
      { key: "collection_id", label: "Collection ID", type: "text", required: true },
      { key: "x_signature_key", label: "X-Signature Key", type: "password", required: true },
    ],
    website: "https://www.billplz.com",
    description: "Malaysia's simplest FPX direct debit and online billing platform",
  },
  {
    id: "revenue_monster",
    name: "Revenue Monster",
    countries: ["MY"],
    supported_currencies: ["MYR"],
    supported_methods: ["ewallet", "qr", "card"],
    credential_fields: [
      { key: "client_id", label: "Client ID", type: "text", required: true },
      { key: "client_secret", label: "Client Secret", type: "password", required: true },
      { key: "private_key", label: "Private Key", type: "password", required: true },
      { key: "store_id", label: "Store ID", type: "text", required: true },
    ],
    website: "https://www.revenuemonster.my",
    description: "Malaysia unified payment — Touch'n Go, Boost, GrabPay, Shopee Pay, DuitNow QR",
  },
  {
    id: "xendit",
    name: "Xendit",
    countries: ["ID", "PH", "MY", "TH", "VN"],
    supported_currencies: ["IDR", "PHP", "MYR", "THB", "VND"],
    supported_methods: ["card", "ewallet", "bank_transfer", "qr"],
    credential_fields: [
      { key: "secret_key", label: "Secret API Key", type: "password", required: true },
      { key: "callback_token", label: "Callback Verification Token", type: "password", required: false },
    ],
    website: "https://www.xendit.co",
    description: "Indonesia & Southeast Asia — cards, e-wallets, bank transfer, QR payments",
  },
  {
    id: "razorpay",
    name: "Razorpay",
    countries: ["IN"],
    supported_currencies: ["INR"],
    supported_methods: ["card", "ewallet", "bank_transfer", "qr"],
    credential_fields: [
      { key: "key_id", label: "Key ID", type: "text", placeholder: "rzp_live_...", required: true },
      { key: "key_secret", label: "Key Secret", type: "password", required: true },
    ],
    website: "https://razorpay.com",
    description: "India's leading payment gateway — UPI, cards, netbanking, wallets",
  },
  {
    id: "2c2p",
    name: "2C2P",
    countries: ["TH", "MY", "SG", "ID", "PH", "VN", "MM"],
    supported_currencies: ["THB", "MYR", "SGD", "IDR", "PHP", "VND", "MMK"],
    supported_methods: ["card", "ewallet", "bank_transfer", "qr", "bnpl"],
    credential_fields: [
      { key: "merchant_id", label: "Merchant ID", type: "text", required: true },
      { key: "secret_key", label: "Secret Key", type: "password", required: true },
    ],
    website: "https://2c2p.com",
    description: "Southeast Asia cross-border payment platform — 300+ payment methods",
  },
  {
    id: "omise",
    name: "Omise (Opn Payments)",
    countries: ["TH", "JP", "SG", "MY"],
    supported_currencies: ["THB", "JPY", "SGD", "MYR"],
    supported_methods: ["card", "ewallet", "bank_transfer"],
    credential_fields: [
      { key: "public_key", label: "Public Key", type: "text", placeholder: "pkey_...", required: true },
      { key: "secret_key", label: "Secret Key", type: "password", placeholder: "skey_...", required: true },
    ],
    website: "https://www.opn.ooo",
    description: "Thailand & Japan payment gateway — PromptPay, cards, Rabbit LINE Pay",
  },
  {
    id: "paystack",
    name: "Paystack",
    countries: ["NG", "GH", "ZA", "KE"],
    supported_currencies: ["NGN", "GHS", "ZAR", "KES"],
    supported_methods: ["card", "bank_transfer", "ewallet"],
    credential_fields: [
      { key: "secret_key", label: "Secret Key", type: "password", placeholder: "sk_live_...", required: true },
      { key: "public_key", label: "Public Key", type: "text", placeholder: "pk_live_...", required: true },
    ],
    website: "https://paystack.com",
    description: "Africa's leading payment gateway — cards, bank transfers, mobile money",
  },
  {
    id: "tap_payments",
    name: "Tap Payments",
    countries: ["AE", "SA", "KW", "BH", "QA", "OM", "EG", "JO"],
    supported_currencies: ["AED", "SAR", "KWD", "BHD", "QAR", "OMR", "EGP", "JOD"],
    supported_methods: ["card", "ewallet"],
    credential_fields: [
      { key: "secret_key", label: "Secret Key", type: "password", placeholder: "sk_live_...", required: true },
    ],
    website: "https://www.tap.company",
    description: "Middle East & North Africa — cards, Apple Pay, mada, KNET, Fawry",
  },
  {
    id: "mollie",
    name: "Mollie",
    countries: [
      "NL", "DE", "FR", "BE", "AT", "CH", "ES", "IT", "PT", "GB", "FI", "SE", "DK", "NO", "PL",
      "CZ", "HU", "IE",
    ],
    supported_currencies: ["EUR", "GBP", "CHF", "SEK", "DKK", "NOK", "PLN", "CZK", "HUF"],
    supported_methods: ["card", "bank_transfer", "bnpl"],
    credential_fields: [
      { key: "api_key", label: "API Key", type: "password", placeholder: "live_...", required: true },
    ],
    website: "https://www.mollie.com",
    description: "Europe payment gateway — iDEAL, SEPA, Bancontact, Klarna, cards",
  },
  {
    id: "mercadopago",
    name: "MercadoPago",
    countries: ["BR", "MX", "AR", "CO", "CL", "PE", "UY"],
    supported_currencies: ["BRL", "MXN", "ARS", "COP", "CLP", "PEN", "UYU"],
    supported_methods: ["card", "ewallet", "bank_transfer", "qr"],
    credential_fields: [
      { key: "access_token", label: "Access Token", type: "password", required: true },
      { key: "public_key", label: "Public Key", type: "text", required: true },
    ],
    website: "https://www.mercadopago.com",
    description: "Latin America's largest payment platform — Pix, OXXO, Boleto, cards",
  },
  {
    id: "square",
    name: "Square",
    countries: ["US", "CA", "AU", "GB", "JP", "IE", "FR", "ES"],
    supported_currencies: ["USD", "CAD", "AUD", "GBP", "JPY", "EUR"],
    supported_methods: ["card", "ewallet"],
    credential_fields: [
      { key: "access_token", label: "Access Token", type: "password", required: true },
      { key: "location_id", label: "Location ID", type: "text", required: true },
      {
        key: "environment",
        label: "Environment",
        type: "select",
        required: true,
        options: [
          { value: "sandbox", label: "Sandbox" },
          { value: "production", label: "Production" },
        ],
      },
    ],
    website: "https://squareup.com",
    description: "POS hardware + software — cards, Apple Pay, Google Pay, Cash App",
  },
  {
    id: "adyen",
    name: "Adyen",
    countries: ["GLOBAL"],
    supported_currencies: [
      "USD", "EUR", "GBP", "AUD", "CAD", "JPY", "SGD", "HKD", "MYR", "IDR", "THB", "PHP", "INR",
      "BRL", "MXN", "AED", "SAR", "ZAR", "KRW", "TWD", "NZD", "CHF", "SEK", "DKK", "NOK", "PLN",
    ],
    supported_methods: ["card", "ewallet", "bank_transfer", "qr", "bnpl"],
    credential_fields: [
      { key: "api_key", label: "API Key", type: "password", required: true },
      { key: "merchant_account", label: "Merchant Account", type: "text", required: true },
      { key: "client_key", label: "Client Key", type: "text", placeholder: "live_...", required: false },
    ],
    website: "https://www.adyen.com",
    description: "Enterprise-grade unified commerce platform — 250+ payment methods worldwide",
  },
];

export function getAllGateways(): PaymentGatewayInfo[] {
  return GATEWAYS;
}

export function getGatewaysForCountry(countryCode: string): PaymentGatewayInfo[] {
  return GATEWAYS.filter(
    (g) => g.countries.includes(countryCode) || g.countries.includes("GLOBAL")
  );
}
