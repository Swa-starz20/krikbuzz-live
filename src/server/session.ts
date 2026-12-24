import { SignJWT, jwtVerify } from "jose";
import type { User } from "../shared/auth";
import { HttpError } from "./http";

const issuer = "krikbuzz-live";
const audience = "krikbuzz-live-api";
const encoder = new TextEncoder();

function key(secret: string | undefined) {
  if (!secret || encoder.encode(secret).byteLength < 32) {
    throw new HttpError(503, "Authentication is unavailable");
  }
  return encoder.encode(secret);
}

export async function issueSession(user: User, secret: string | undefined) {
  const token = await new SignJWT({ email: user.email, name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key(secret));
  return { token, user };
}

export async function authenticate(request: Request, secret: string | undefined): Promise<User> {
  const header = request.headers.get("Authorization");
  const token = header && /^Bearer ([A-Za-z0-9_.-]{1,4096})$/i.exec(header)?.[1];
  if (!token) throw new HttpError(401, "Authentication required");
  const signingKey = key(secret);
  try {
    const { payload } = await jwtVerify(token, signingKey, {
      algorithms: ["HS256"],
      issuer,
      audience,
      typ: "JWT",
      requiredClaims: ["exp", "iat", "sub"],
    });
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.name !== "string"
      || (payload.role !== "fan" && payload.role !== "admin")) {
      throw new Error("Invalid session claims");
    }
    return { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
  } catch {
    throw new HttpError(401, "Invalid or expired session");
  }
}

export function requireAdmin(user: User) {
  if (user.role !== "admin") throw new HttpError(403, "Administrator access required");
}
