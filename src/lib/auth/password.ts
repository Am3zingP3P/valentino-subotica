import bcrypt from "bcryptjs";

const COST = 12;
export const MIN_PASSWORD_LENGTH = 10;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Constant-ish time dummy compare so unknown e-mails take as long as wrong passwords. */
let dummyHash: Promise<string> | null = null;
export async function dummyVerify(password: string): Promise<void> {
  dummyHash ??= bcrypt.hash("valentino-dummy-password", COST);
  await bcrypt.compare(password, await dummyHash).catch(() => false);
}

export function passwordProblem(password: string): "too_short" | "too_long" | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "too_short";
  if (password.length > 200) return "too_long";
  return null;
}
