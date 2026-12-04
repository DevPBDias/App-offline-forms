import type { EncryptedBlob, EncryptedJson } from "@/domain/types";

const PBKDF2_ITERATIONS = 600_000;
const ENCRYPTED_MARKER = "aes-gcm-v1";

let activeVault: {
  userId: string;
  key: CryptoKey;
  allowForeignRecords: boolean;
} | null = null;

function cryptoApi() {
  if (!globalThis.crypto?.subtle) {
    throw new Error("A criptografia local exige um navegador em contexto seguro.");
  }
  return globalThis.crypto;
}

function encodeBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomBytes(length: number) {
  return cryptoApi().getRandomValues(new Uint8Array(length));
}

function additionalData(context: string) {
  return new TextEncoder().encode(`siga:${context}`);
}

export function normalizeVaultEmail(email: string) {
  return email.trim().toLocaleLowerCase("en-US");
}

export async function hashVaultEmail(email: string) {
  const digest = await cryptoApi().subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalizeVaultEmail(email)),
  );
  return encodeBase64(new Uint8Array(digest));
}

export async function deriveVaultKey(pin: string, salt: string) {
  const api = cryptoApi();
  const material = await api.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return api.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: decodeBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function createVaultSalt() {
  return encodeBase64(randomBytes(16));
}

export function activateVault(
  userId: string,
  key: CryptoKey,
  allowForeignRecords = false,
) {
  activeVault = { userId, key, allowForeignRecords };
}

export function lockVault() {
  activeVault = null;
}

export function activeVaultUserId() {
  return activeVault?.userId ?? null;
}

export function activeVaultAllowsForeignRecords() {
  return activeVault ? activeVault.allowForeignRecords : true;
}

function keyFor(userId: string) {
  if (!activeVault || activeVault.userId !== userId) {
    throw new Error("Desbloqueie o cofre local para acessar os dados deste usuário.");
  }
  return activeVault.key;
}

export function isEncryptedJson(value: unknown): value is EncryptedJson {
  return Boolean(
    value &&
      typeof value === "object" &&
      "__sigaEncrypted" in value &&
      value.__sigaEncrypted === ENCRYPTED_MARKER &&
      "iv" in value &&
      typeof value.iv === "string" &&
      "ciphertext" in value &&
      typeof value.ciphertext === "string",
  );
}

export function isEncryptedBlob(value: unknown): value is EncryptedBlob {
  return Boolean(
    value &&
      typeof value === "object" &&
      "__sigaEncrypted" in value &&
      value.__sigaEncrypted === ENCRYPTED_MARKER &&
      "iv" in value &&
      typeof value.iv === "string" &&
      "ciphertext" in value &&
      value.ciphertext instanceof Blob,
  );
}

export async function encryptJson(
  userId: string,
  value: unknown,
  context: string,
): Promise<EncryptedJson> {
  const iv = randomBytes(12);
  const encrypted = await cryptoApi().subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(context) },
    keyFor(userId),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return {
    __sigaEncrypted: ENCRYPTED_MARKER,
    iv: encodeBase64(iv),
    ciphertext: encodeBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptJson<T>(
  userId: string,
  value: EncryptedJson,
  context: string,
): Promise<T> {
  return decryptJsonWithKey(keyFor(userId), value, context);
}

export async function decryptJsonWithKey<T>(
  key: CryptoKey,
  value: EncryptedJson,
  context: string,
) {
  const decrypted = await cryptoApi().subtle.decrypt(
    {
      name: "AES-GCM",
      iv: decodeBase64(value.iv),
      additionalData: additionalData(context),
    },
    key,
    decodeBase64(value.ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

export async function encryptBlob(
  userId: string,
  value: Blob,
  context: string,
): Promise<EncryptedBlob> {
  const iv = randomBytes(12);
  const encrypted = await cryptoApi().subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(context) },
    keyFor(userId),
    await value.arrayBuffer(),
  );
  return {
    __sigaEncrypted: ENCRYPTED_MARKER,
    iv: encodeBase64(iv),
    ciphertext: new Blob([encrypted], { type: "application/octet-stream" }),
  };
}

export async function decryptBlob(
  userId: string,
  value: EncryptedBlob,
  context: string,
  mimeType: string,
) {
  const decrypted = await cryptoApi().subtle.decrypt(
    {
      name: "AES-GCM",
      iv: decodeBase64(value.iv),
      additionalData: additionalData(context),
    },
    keyFor(userId),
    await value.ciphertext.arrayBuffer(),
  );
  return new Blob([decrypted], { type: mimeType });
}
