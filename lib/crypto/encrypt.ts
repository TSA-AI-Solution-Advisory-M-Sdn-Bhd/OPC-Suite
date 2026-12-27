import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";

function getSecret(): Buffer {
  const secret = process.env.AI_KEY_ENCRYPTION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AI_KEY_ENCRYPTION_SECRET must be set in production (64-char hex string)"
      );
    }
    return Buffer.from("0".repeat(64), "hex");
  }
  const buf = Buffer.from(secret, "hex");
  if (buf.length !== 32) {
    throw new Error("AI_KEY_ENCRYPTION_SECRET must be a 64-char hex string (32 bytes)");
  }
  return buf;
}

export function encryptApiKey(plainKey: string): string {
  const key = getSecret();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), encrypted.toString("hex"), tag.toString("hex")].join(":");
}

export function decryptApiKey(encrypted: string): string {
  const key = getSecret();
  const [ivHex, dataHex, tagHex] = encrypted.split(":");
  if (!ivHex || !dataHex || !tagHex) throw new Error("Invalid encrypted key format");
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return decipher.update(Buffer.from(dataHex, "hex")).toString("utf8") + decipher.final("utf8");
}
