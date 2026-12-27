import { generateText, type LanguageModel } from "ai";

export interface BusinessCardData {
  name?: string;
  title?: string;
  company?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  whatsapp?: string;
  wechat?: string;
  linkedin?: string;
  notes?: string;
}

export interface ProductData {
  name?: string;
  description?: string;
  price?: string;
  sku?: string;
  category?: string;
  specifications?: string;
  features?: string[];
}

export async function extractBusinessCard(
  imageUrl: string,
  aiModel: LanguageModel
): Promise<{ data: BusinessCardData; tokensUsed: number }> {
  const { text, usage } = await generateText({
    model: aiModel,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Extract all information from this business card image and return as JSON with these fields:
name, title, company, email, phone, website, address, whatsapp, wechat, linkedin, notes.
Return only valid JSON, no markdown, no explanation.`,
          },
          {
            type: "image",
            image: imageUrl,
          },
        ],
      },
    ],
    maxOutputTokens: 500,
  });

  const tokensUsed = (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
  let data: BusinessCardData = {};
  try {
    data = JSON.parse(text.replace(/```json\n?|\n?```/g, "").trim());
  } catch {
    data = {};
  }

  return { data, tokensUsed };
}

export interface ReceiptData {
  merchant_name?: string;
  date?: string;
  total_amount?: number;
  currency?: string;
  tax_amount?: number;
  items?: { description: string; qty: number; unit_price: number }[];
  payment_method?: string;
  receipt_number?: string;
  category?: string;
}

export async function extractReceiptInfo(
  imageUrl: string,
  aiModel: LanguageModel
): Promise<{ data: ReceiptData; tokensUsed: number }> {
  const { text, usage } = await generateText({
    model: aiModel,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Extract all information from this receipt/invoice image and return as JSON with these fields:
merchant_name (store or vendor name),
date (YYYY-MM-DD format),
total_amount (number, the final total paid),
currency (e.g. MYR, USD, SGD — infer from context if not explicit),
tax_amount (number, if shown),
items (array of { description, qty, unit_price } for each line item),
payment_method (cash, card, ewallet, etc.),
receipt_number (if shown),
category (one of: meals, transport, accommodation, office_supplies, entertainment, training, medical, mileage, communication, other).
Return only valid JSON, no markdown, no explanation.`,
          },
          {
            type: "image",
            image: imageUrl,
          },
        ],
      },
    ],
    maxOutputTokens: 1000,
  });

  const tokensUsed = (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
  let data: ReceiptData = {};
  try {
    data = JSON.parse(text.replace(/```json\n?|\n?```/g, "").trim());
  } catch {
    data = {};
  }

  return { data, tokensUsed };
}

export async function extractProductInfo(
  imageUrl: string,
  aiModel: LanguageModel
): Promise<{ data: ProductData; tokensUsed: number }> {
  const { text, usage } = await generateText({
    model: aiModel,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Extract all product information from this image or document and return as JSON with these fields:
name, description, price, sku, category, specifications, features (array).
Return only valid JSON, no markdown, no explanation.`,
          },
          {
            type: "image",
            image: imageUrl,
          },
        ],
      },
    ],
    maxOutputTokens: 800,
  });

  const tokensUsed = (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
  let data: ProductData = {};
  try {
    data = JSON.parse(text.replace(/```json\n?|\n?```/g, "").trim());
  } catch {
    data = {};
  }

  return { data, tokensUsed };
}
