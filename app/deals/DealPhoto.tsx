"use client";
import { useState } from "react";
export default function DealPhoto({
  image,
  title,
}: {
  image: string;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="photo-error">Photo unavailable</span>
  ) : (
    <img
      src={image}
      alt={title}
      width="230"
      height="190"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
