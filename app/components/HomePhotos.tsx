"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
type Photo = { id: string; title: string; image: string; alternate?: string };
export function useHomePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  useEffect(() => {
    const cancel = new AbortController();
    fetch("/api/home-deals", { signal: cancel.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setPhotos(data);
      })
      .catch(() => {});
    return () => cancel.abort();
  }, []);
  return photos;
}
export function HeroPhotos({ photos }: { photos: Photo[] }) {
  return (
    <div aria-hidden="true" className="hero-photos">
      {["shoes", "watches", "audio", "phones"].map((id, i) => {
        const photo = photos.find((p) => p.id === id);
        return photo?.image ? (
          <img
            className={"float-item item-" + i}
            key={photo.alternate || photo.image}
            alt=""
            src={photo.alternate || photo.image}
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.src !== photo.image) e.currentTarget.src = photo.image;
              else e.currentTarget.hidden = true;
            }}
          />
        ) : null;
      })}
    </div>
  );
}
export function CategoryPhotos({ photos }: { photos: Photo[] }) {
  if (!photos.length) return null;
  return (
    <section
      className="home-categories"
      aria-labelledby="home-categories-title"
    >
      <header>
        <h2 id="home-categories-title">Shop by category</h2>
        <Link href="/deals/today" prefetch={false}>
          View all deals →
        </Link>
      </header>
      <div>
        {photos.map((p) => (
          <Link href={"/deals/today#" + p.id} key={p.id} prefetch={false}>
            <span>
              <img
                alt=""
                width={110}
                height={100}
                src={p.image}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (p.alternate && e.currentTarget.src !== p.alternate)
                    e.currentTarget.src = p.alternate;
                  else e.currentTarget.closest("a")?.setAttribute("hidden", "");
                }}
              />
            </span>
            {p.title}
          </Link>
        ))}
      </div>
    </section>
  );
}
