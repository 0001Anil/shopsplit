import { publisherId } from "../../lib/adsense";

export default function AdSense() {
  if (!publisherId) return null;
  return (
    <script
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${publisherId}`}
      crossOrigin="anonymous"
    />
  );
}
