export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("Request body is too large.");
    this.name = "RequestBodyTooLargeError";
  }
}

export async function readLimitedRequestBody(
  request: Request,
  maxBytes: number = 50000
): Promise<string> {

  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes <= 0
  ) {
    throw new Error("Invalid request size limit.");
  }

  const contentLength =
    request.headers.get("content-length");

  if (
    contentLength !== null &&
    Number(contentLength) > maxBytes
  ) {
    throw new RequestBodyTooLargeError();
  }

  if (!request.body) {
    return "";
  }

  const reader = request.body.getReader();

  const decoder = new TextDecoder("utf-8", {
    fatal: true
  });

  let totalBytes = 0;
  let result = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        throw new RequestBodyTooLargeError();
      }

      result += decoder.decode(value, {
        stream: true
      });
    }

    result += decoder.decode();

    return result;

  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;

  } finally {
    reader.releaseLock();
  }
}
