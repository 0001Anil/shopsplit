
"use client";

import BackNav from "../components/BackNav";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { startGoogleLogin } from "../../lib/supabase/google-login";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    const authError = url.searchParams.get("error");

    if (authError === "google_auth_failed") {
      setError("Google sign-in was unsuccessful. Please try again.");
    } else if (authError === "account_sync_failed") {
      setError("Unable to prepare your account. Please try again.");
    } else if (authError === "account_suspended") {
      setError("This account is suspended. Contact ShopSplit support for help.");
    } else {
      return;
    }

    url.searchParams.delete("error");
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash
    );
  }, []);
  const [success, setSuccess] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleGoogleLogin() {
    if (loading || googleLoading || success) return;

    setError("");
    setGoogleLoading(true);

    try {
      await startGoogleLogin();
    } catch {
      setError("Unable to connect to Google. Please try again.");
      setGoogleLoading(false);
    }
  }


  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (loading || googleLoading || success) return;

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (!response.ok || !data.success) {
        setError(data.message || "Login failed.");
        return;
      }

      setSuccess(true);
      setPassword("");

      router.replace("/");
      router.refresh();

    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-card">

        <BackNav><Link href="/" className="login-brand">
          Shop <span>Split</span>
        </Link></BackNav>

        <p className="login-tagline">
          Compare before you buy
        </p>

        <div className="login-icon">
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
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
          </svg>
        </div>

        <h1>Welcome back!</h1>

        <p className="login-description">
            Shop smarter. Compare prices. Earn rewards.
        </p>

        <form onSubmit={handleSubmit}>

          <label htmlFor="email">Email address</label>

          <input
            id="email"
            className="login-input"
            type="email"
            placeholder="Enter your email address"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            required
          />

          <label htmlFor="password">Password</label>

          <div className="password-wrapper">

            <input
              id="password"
              className="login-input password-input"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              className="password-toggle"
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              onClick={() =>
                setShowPassword(!showPassword)
              }
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />

                {showPassword && (
                  <path d="M3 3l18 18" />
                )}
              </svg>
            </button>

          </div>

          <div className="forgot-row">
            <Link href="/forgot-password">
              Forgot password?
            </Link>
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="login-success" role="status">
              Login successful! Redirecting...
            </div>
          )}

          <button
            type="submit"
            className="login-button"
            disabled={loading || success}
          >
            {success
              ? "Login successful"
              : loading
              ? "Logging in..."
              : "Log In"}
          </button>

        </form>

        <div className="login-divider">
          <span />
          <p>OR</p>
          <span />
        </div>

        <button
          type="button"
          className="google-button" onClick={handleGoogleLogin} disabled={loading || googleLoading || success}
        >
          <svg width="21" height="21" viewBox="0 0 48 48">
            <path
              fill="#4285F4"
              d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z"
            />
            <path
              fill="#34A853"
              d="M24 44c5.5 0 10.1-1.8 13.5-4.6l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8V33A20 20 0 0 0 24 44Z"
            />
            <path
              fill="#FBBC05"
              d="M12.6 27.8a12 12 0 0 1 0-7.6V15H5.8a20 20 0 0 0 0 18Z"
            />
            <path
              fill="#EA4335"
              d="M24 11.8c3 0 5.7 1 7.8 3.1l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.8 15l6.8 5.2c1.6-4.8 6.1-8.4 11.4-8.4Z"
            />
          </svg>

          {googleLoading ? "Connecting to Google..." : "Continue with Google"}
        </button>



        <p className="register-link">
          Don't have an account?{" "}
          <Link href="/register">
            Create account
          </Link>
        </p>

        <div className="login-footer">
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
          Safe and secure login
        </div>

      </div>

      <style jsx>{`
        .login-screen {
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

        .login-card {
          width: 100%;
          max-width: 480px;
          box-sizing: border-box;
          background: white;
          padding: 38px;
          border-radius: 28px;
          box-shadow: 0 15px 50px rgba(80, 50, 110, 0.08);
        }

        .login-brand {
          display: block;
          text-align: center;
          font-size: 32px;
          font-weight: 800;
          color: #29243b;
          text-decoration: none;
        }

        .login-brand span {
          color: #9673ca;
        }

        .login-tagline {
          text-align: center;
          color: #777;
          font-size: 14px;
          margin: 8px 0 26px;
        }

        .login-icon {
          width: 76px;
          height: 76px;
          margin: 0 auto 22px;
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

        .login-description {
          text-align: center;
          color: #777;
          font-size: 14px;
          line-height: 1.6;
          margin-bottom: 28px;
        }

        label {
          display: block;
          color: #29243b;
          font-size: 15px;
          font-weight: 600;
          margin-bottom: 10px;
        }

        .login-input {
          width: 100%;
          box-sizing: border-box;
          padding: 16px;
          border: 1px solid #ddd6e5;
          border-radius: 12px;
          background: #faf8fc;
          color: #29243b;
          font-size: 16px;
          outline: none;
          margin-bottom: 22px;
        }

        .login-input:focus {
          border-color: #9673ca;
          box-shadow: 0 0 0 3px #eee5fa;
        }

        .password-wrapper {
          position: relative;
        }

        .password-input {
          padding-right: 50px;
          margin-bottom: 0;
        }

        .password-toggle {
          position: absolute;
          right: 14px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: transparent;
          color: #888;
          cursor: pointer;
          display: flex;
          align-items: center;
          padding: 4px;
        }

        .forgot-row {
          display: flex;
          justify-content: flex-end;
          margin-top: 14px;
        }

        .forgot-row a {
          color: #825eb9;
          font-size: 14px;
          font-weight: 600;
          text-decoration: none;
        }

        .login-button {
          width: 100%;
          padding: 17px;
          margin-top: 24px;
          border: none;
          border-radius: 12px;
          background: #9673ca;
          color: white;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s;
        }

        .login-button:hover:not(:disabled) {
          background: #825eb9;
        }

        .login-button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .login-divider {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 25px 0;
        }

        .login-divider span {
          flex: 1;
          height: 1px;
          background: #e8e4ec;
        }

        .login-divider p {
          font-size: 13px;
          color: #999;
          margin: 0;
        }

        .google-button {
          width: 100%;
          padding: 15px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          background: white;
          border: 1px solid #ddd6e5;
          border-radius: 12px;
          color: #29243b;
          font-size: 15px;
          font-weight: 600;
        }

        .google-button:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        .google-note {
          text-align: center;
          color: #888;
          font-size: 12px;
          margin-top: 8px;
        }

        .register-link {
          text-align: center;
          color: #777;
          font-size: 14px;
          margin-top: 24px;
          line-height: 1.7;
        }

        .register-link a {
          color: #825eb9;
          font-weight: 700;
          text-decoration: none;
        }

        .login-error {
          margin-top: 16px;
          padding: 12px;
          background: #fff0f0;
          color: #b42318;
          border-radius: 8px;
          font-size: 14px;
        }

        .login-success {
          margin-top: 16px;
          padding: 12px;
          background: #e4f6ed;
          color: #237a50;
          border-radius: 8px;
          font-size: 14px;
        }

        .login-footer {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          border-top: 1px solid #eee;
          padding-top: 20px;
          margin-top: 26px;
          color: #888;
          font-size: 13px;
        }

        @media (max-width: 480px) {
          .login-screen {
            padding: 16px;
          }

          .login-card {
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
