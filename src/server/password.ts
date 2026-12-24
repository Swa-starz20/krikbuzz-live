import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const scheme = "scrypt-v1";
const options = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, options, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${scheme}:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encodedHash?: string) {
  const match = /^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{64})$/.exec(encodedHash ?? "");
  const salt = Buffer.from(match?.[1] ?? "0".repeat(32), "hex");
  const actual = await derive(password, salt);
  const expected = Buffer.from(match?.[2] ?? "0".repeat(64), "hex");
  return timingSafeEqual(actual, expected) && match !== null;
}
