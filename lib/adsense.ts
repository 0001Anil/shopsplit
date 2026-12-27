const configured = process.env.NEXT_PUBLIC_ADSENSE_PUBLISHER_ID?.trim() ?? "pub-8978125898095839";
if (configured && !/^(?:ca-)?pub-[0-9]{16}$/.test(configured)) {
  throw new Error("NEXT_PUBLIC_ADSENSE_PUBLISHER_ID must be pub- followed by 16 digits");
}

export const publisherId = configured?.replace(/^ca-/, "");
