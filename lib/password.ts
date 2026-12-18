
import {
  pbkdf2,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ITERATIONS = 600000;
const KEY_LENGTH = 32;
const ALGORITHM = "pbkdf2_sha256";

function derivePassword(
  password: string,
  salt: Buffer,
  iterations: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    pbkdf2(
      password,
      salt,
      iterations,
      KEY_LENGTH,
      "sha256",
      (error, derivedKey) => {
        if (error) {
          reject(error);
        } else {
          resolve(derivedKey);
        }
      }
    );
  });
}

export async function hashPassword(
  password: string
): Promise<string> {
  const salt = randomBytes(16);

  const hash = await derivePassword(
    password,
    salt,
    ITERATIONS
  );

  return `${ALGORITHM}$${ITERATIONS}$${salt.toString(
    "hex"
  )}$${hash.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");

  if (parts.length !== 4) return false;

  const [algorithm, iterationText, saltHex, expectedHash] =
    parts;

  const iterations = Number(iterationText);

  if (
    algorithm !== ALGORITHM ||
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > 1000000 ||
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{64}$/i.test(expectedHash)
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(expectedHash, "hex");

  const actual = await derivePassword(
    password,
    salt,
    iterations
  );

  return timingSafeEqual(actual, expected);
}
