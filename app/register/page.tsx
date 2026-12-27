
"use client";

import BackNav from "../components/BackNav";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { startGoogleLogin } from "../../lib/supabase/google-login";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleGoogleLogin() {
    if (loading || googleLoading || success) return;

    setMessage("");
    setGoogleLoading(true);

    try {
      await startGoogleLogin();
    } catch {
      setMessage("Unable to connect to Google. Please try again.");
      setGoogleLoading(false);
    }
  }


  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || googleLoading || success) return;
    setMessage("");
    setSuccess(false);

    if (password.length < 12 || password.length > 128) {
      setMessage("Password must contain 12-128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (response.ok && data.success) {
        setSuccess(true);

        const registeredEmail = email.trim().toLowerCase();



        window.location.href =
          "/verify-email?email=" +
          encodeURIComponent(registeredEmail);

        return;
      } else {
        setMessage(data.message || "Registration failed.");
      }
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="register-page">
      <div className="register-card">
        <BackNav><Link href="/" className="brand">
          Shop<span>Split</span>
        </Link></BackNav>

        <p className="tagline">Compare before you buy</p>

        <h1>Create your account</h1>

        <p className="subtitle">
          Shop smarter. Compare prices. Earn rewards.
        </p>

        <form onSubmit={handleRegister}>
          <label htmlFor="name">Full name</label>
          <input
            id="name"
            type="text"
            placeholder="Enter your full name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            placeholder="Enter your email address"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Create a password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={12}
            maxLength={128}
            required
          />

          <label htmlFor="confirmPassword">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            placeholder="Confirm your password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />

          <div className="show-password">
            <input
              id="showPassword"
              type="checkbox"
              checked={showPassword}
              onChange={(e) =>
                setShowPassword(e.target.checked)
              }
            />
            <label htmlFor="showPassword">
              Show passwords
            </label>
          </div>

          {message && (
            <div
              role="status"
              className={success ? "success" : "error"}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            className="register-button"
            disabled={loading || success}
          >
            {loading
              ? "Creating account..."
              : success
              ? "Account created"
              : "Create Account"}
          </button>
        </form>

        <div className="separator">OR</div>

        <button
          type="button"
          className="google-button" onClick={handleGoogleLogin} disabled={loading || googleLoading || success}
        >
          <span className="google-icon">G</span>
          {googleLoading ? "Connecting to Google..." : "Continue with Google"}

        </button>

        <p className="login-text">
          Already have an account?{" "}
          <Link href="/login" style={{ color: "#9575cd", fontWeight: 600, textDecoration: "none" }}>Login</Link>
        </p>

        <Link href="/" className="back-home">
          ← Back to ShopSplit
        </Link>
      </div>

      <style jsx>{`
        .register-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 30px 16px;
          background: linear-gradient(
            135deg,
            #f3e8ff,
            #fff1f5,
            #e8f7f1
          );
          font-family: Arial, sans-serif;
          color: #292438;
        }

        .register-card {
          width: 100%;
          max-width: 460px;
          box-sizing: border-box;
          background: white;
          padding: 35px;
          border-radius: 25px;
          box-shadow: 0 15px 50px rgba(90, 60, 130, 0.12);
        }

        .brand {
          display: block;
          text-align: center;
          font-size: 32px;
          font-weight: 800;
          color: #302540;
          text-decoration: none;
        }

        .brand span {
          color: #9270cf;
        }

        .tagline {
          text-align: center;
          color: #777;
          font-size: 13px;
          margin: 5px 0 28px;
        }

        h1 {
          text-align: center;
          font-size: 25px;
          margin: 0 0 10px;
        }

        .subtitle {
          text-align: center;
          color: #777;
          font-size: 13px;
          margin-bottom: 25px;
        }

        label {
          display: block;
          font-size: 14px;
          font-weight: 600;
          margin-bottom: 7px;
        }

        input:not([type="checkbox"]) {
          box-sizing: border-box;
          width: 100%;
          padding: 13px;
          border: 1px solid #ded6eb;
          border-radius: 10px;
          margin-bottom: 17px;
          background: #fcfaff;
          color: #292438;
          font-size: 14px;
          outline: none;
        }

        input:focus {
          border-color: #9270cf;
          box-shadow: 0 0 0 3px #eee5ff;
        }

        .show-password {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 18px;
        }

        .show-password label {
          margin: 0;
          font-weight: normal;
          font-size: 13px;
        }

        .show-password input {
          accent-color: #9270cf;
        }

        .register-button {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 12px;
          background: #9270cf;
          color: white;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
        }

        .register-button:hover:not(:disabled) {
          background: #7c5ab9;
        }

        button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .separator {
          text-align: center;
          color: #999;
          font-size: 12px;
          margin: 20px 0;
        }

        .google-button {
          width: 100%;
          padding: 12px;
          border: 1px solid #ddd;
          border-radius: 12px;
          background: white;
          color: #333;
          font-size: 14px;
        }

        .google-icon {
          color: #4285f4;
          font-size: 20px;
          font-weight: bold;
          margin-right: 10px;
        }

        .google-button small {
          display: block;
          margin-top: 4px;
          color: #777;
        }

        .login-text {
          text-align: center;
          font-size: 13px;
          margin-top: 20px;
          color: #777;
        }

        .login-text span {
          color: #9270cf;
          font-weight: 600;
        }

        .back-home {
          display: block;
          text-align: center;
          color: #9270cf;
          text-decoration: none;
          font-size: 13px;
          margin-top: 18px;
        }

        .success,
        .error {
          padding: 12px;
          border-radius: 8px;
          margin-bottom: 15px;
          font-size: 13px;
        }

        .success {
          background: #e6f7ed;
          color: #247344;
        }

        .error {
          background: #ffe9ec;
          color: #b42335;
        }

        @media (max-width: 480px) {
          .register-card {
            padding: 24px;
          }
        }
      `}</style>
    </main>
  );
}
