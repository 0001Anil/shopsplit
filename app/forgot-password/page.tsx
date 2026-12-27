
"use client";

import BackNav from "../components/BackNav";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      const response = await fetch("/api/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to process request.");
        return;
      }

      sessionStorage.setItem("resetEmail", normalizedEmail);
      router.push("/reset-password");

    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="forgot-screen">
      <div className="forgot-card">

        <BackNav><Link href="/" className="forgot-brand">
          Shop <span>Split</span>
        </Link></BackNav>

        <p className="forgot-tagline">
          Compare before you buy
        </p>

        <div className="forgot-icon">
          <svg
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5" />
            <path d="m11.5 11.5 9 9" />
            <path d="m16 16 3-3" />
            <path d="m19 19 3-3" />
          </svg>
        </div>

        <h1>Forgot your password?</h1>

        <p className="forgot-description">
          Don't worry! Enter your registered email address
          and we'll send you a verification code if your
          account is eligible.
        </p>

        <form onSubmit={handleSubmit}>

          <label htmlFor="email">Email address</label>

          <input
            id="email"
            type="email"
            placeholder="Enter your email address"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            required
          />

          {error && (
            <div className="forgot-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Sending code..." : "Send Reset Code"}
          </button>

        </form>

        <Link href="/login" className="forgot-back">
          &larr; Back to login
        </Link>

        <div className="forgot-footer">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
          Secure password recovery
        </div>

      </div>

      <style jsx>{`
        .forgot-screen {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          background: linear-gradient(
            135deg,
            #f1e5fa,
            #fcebf0,
            #eef0fc
          );
          font-family: Arial, sans-serif;
        }

        .forgot-card {
          width: 100%;
          max-width: 480px;
          box-sizing: border-box;
          background: white;
          padding: 40px;
          border-radius: 28px;
          box-shadow: 0 15px 50px rgba(80, 50, 110, 0.08);
        }

        .forgot-brand {
          display: block;
          text-align: center;
          font-size: 32px;
          font-weight: 800;
          color: #29243b;
          text-decoration: none;
        }

        .forgot-brand span {
          color: #9673ca;
        }

        .forgot-tagline {
          text-align: center;
          color: #777;
          font-size: 14px;
          margin: 8px 0 30px;
        }

        .forgot-icon {
          width: 76px;
          height: 76px;
          margin: 0 auto 24px;
          border-radius: 50%;
          background: #eee5fa;
          color: #9673ca;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        h1 {
          text-align: center;
          color: #29243b;
          font-size: 28px;
          margin-bottom: 12px;
        }

        .forgot-description {
          text-align: center;
          color: #777;
          font-size: 15px;
          line-height: 1.7;
          margin-bottom: 28px;
        }

        label {
          display: block;
          font-size: 15px;
          font-weight: 600;
          color: #29243b;
          margin-bottom: 10px;
        }

        input {
          width: 100%;
          box-sizing: border-box;
          padding: 16px;
          border: 1px solid #ddd6e5;
          border-radius: 12px;
          background: #faf8fc;
          color: #29243b;
          font-size: 16px;
          outline: none;
        }

        input:focus {
          border-color: #9673ca;
          box-shadow: 0 0 0 3px #eee5fa;
        }

        button {
          width: 100%;
          margin-top: 22px;
          padding: 17px;
          border: none;
          border-radius: 12px;
          background: #9673ca;
          color: white;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s;
        }

        button:hover:not(:disabled) {
          background: #825eb9;
        }

        button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .forgot-error {
          margin-top: 14px;
          padding: 12px;
          border-radius: 8px;
          background: #fff0f0;
          color: #b42318;
          font-size: 14px;
        }

        .forgot-back {
          display: block;
          text-align: center;
          margin-top: 28px;
          color: #9673ca;
          font-size: 15px;
          font-weight: 600;
          text-decoration: none;
        }

        .forgot-footer {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 7px;
          border-top: 1px solid #eee;
          margin-top: 28px;
          padding-top: 20px;
          color: #888;
          font-size: 13px;
        }

        @media (max-width: 480px) {
          .forgot-screen {
            padding: 16px;
          }

          .forgot-card {
            padding: 28px 22px;
          }

          h1 {
            font-size: 24px;
          }
        }
      `}</style>
    </main>
  );
}
