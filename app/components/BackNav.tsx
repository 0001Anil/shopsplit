"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./BackNav.module.css";

export default function BackNav({ children }: { children: ReactNode }) {
  const router = useRouter();

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.replace("/");
  }

  return (
    <div className={styles.group}>
      <button type="button" className={styles.back} aria-label="Go back" title="Go back" onClick={goBack}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 12H4m7-7-7 7 7 7" />
        </svg>
      </button>
      <div>{children}</div>
    </div>
  );
}
