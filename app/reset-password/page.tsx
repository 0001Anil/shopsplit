
"use client";

import BackNav from "../components/BackNav";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState<string[]>(
    Array(6).fill("")
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");
  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const savedEmail = sessionStorage.getItem("resetEmail");

    if (!savedEmail) {
      router.replace("/forgot-password");
      return;
    }

    setEmail(savedEmail);
  }, [router]);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown((value) => value - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  function handleOtpChange(index: number, value: string) {
    const digits = value.replace(/\D/g, "");

    if (!digits) {
      setOtp((previous) => {
        const updated = [...previous];
        updated[index] = "";
        return updated;
      });
      return;
    }

    const updated = [...otp];

    digits
      .slice(0, 6 - index)
      .split("")
      .forEach((digit, offset) => {
        updated[index + offset] = digit;
      });

    setOtp(updated);

    inputs.current[
      Math.min(index + digits.length, 5)
    ]?.focus();
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!email || loading || resending || success) return;

    const code = otp.join("");

    if (!/^\d{6}$/.test(code)) {
      setError("Enter a valid six-digit verification code.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          otp: code,
          password,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (!response.ok || !data.success) {
        setError(data.message || "Password reset failed.");
        return;
      }

      setSuccess(true);
      setMessage("Password reset successfully!");
      setPassword("");
      setConfirmPassword("");
      setOtp(Array(6).fill(""));

      sessionStorage.removeItem("resetEmail");

    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resendOtp() {
    if (!email || cooldown > 0 || resending || loading || success) {
      return;
    }

    setError("");
    setMessage("");
    setResending(true);

    try {
      const response = await fetch("/api/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
      };

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to resend code.");
        return;
      }

      setMessage(
        "If eligible, a new verification code will be sent."
      );

      setOtp(Array(6).fill(""));
      setCooldown(60);
      inputs.current[0]?.focus();

    } catch {
      setError("Unable to resend code. Please try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="reset-screen">
      <div className="reset-card">

        <BackNav><Link href="/" className="reset-brand">
          Shop <span>Split</span>
        </Link></BackNav>

        <p className="reset-tagline">
          Compare before you buy
        </p>

        <div className="reset-icon">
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
            <rect x="4" y="10" width="16" height="11" rx="3" />
            <path d="M8 10V6a4 4 0 0 1 8 0v4" />
            <circle cx="12" cy="15" r="1" />
            <path d="M12 16v2" />
          </svg>
        </div>

        <h1>
          {success
            ? "Password updated!"
            : "Reset your password"}
        </h1>

        {!success && (
          <>
            <p className="reset-description">
              Enter the verification code sent to
            </p>

            <p className="reset-email">{email}</p>

            <form onSubmit={handleSubmit}>

              <label>Verification code</label>

              <div
                className="otp-row"
                role="group"
                aria-label="Six-digit verification code"
              >
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      inputs.current[index] = element;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={
                      index === 0 ? "one-time-code" : "off"
                    }
                    aria-label={`OTP digit ${index + 1}`}
                    maxLength={6}
                    value={digit}
                    onChange={(e) =>
                      handleOtpChange(index, e.target.value)
                    }
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Backspace" &&
                        !otp[index] &&
                        index > 0
                      ) {
                        inputs.current[index - 1]?.focus();
                      }
                    }}
                    onPaste={(e) => {
                      e.preventDefault();

                      handleOtpChange(
                        index,
                        e.clipboardData.getData("text")
                      );
                    }}
                  />
                ))}
              </div>

              <label htmlFor="password">
                New password
              </label>

              <input
                id="password"
                className="password-input"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your new password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />

              <p className="password-hint">
                Minimum 8 characters
              </p>

              <label htmlFor="confirmPassword">
                Confirm password
              </label>

              <input
                id="confirmPassword"
                className="password-input"
                type={showPassword ? "text" : "password"}
                placeholder="Confirm your new password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) =>
                  setConfirmPassword(e.target.value)
                }
                minLength={8}
                required
              />

              <label className="show-password">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(e) =>
                    setShowPassword(e.target.checked)
                  }
                />
                Show passwords
              </label>

              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}

              <button
                className="reset-button"
                type="submit"
                disabled={loading || resending || !email}
              >
                {loading
                  ? "Resetting password..."
                  : "Reset Password"}
              </button>

            </form>

            <div className="resend-section">
              <p>Didn't receive the code?</p>

              <button
                type="button"
                className="resend-button"
                onClick={resendOtp}
                disabled={
                  cooldown > 0 ||
                  resending ||
                  loading ||
                  !email
                }
              >
                {resending
                  ? "Sending..."
                  : cooldown > 0
                  ? `Resend OTP in ${cooldown}s`
                  : "Resend OTP"}
              </button>
            </div>
          </>
        )}

        {message && (
          <div className="success-message" role="status">
            {message}
          </div>
        )}

        {success ? (
          <Link href="/login" className="login-button">
            Continue to Login
          </Link>
        ) : (
          <Link href="/login" className="back-link">
            &larr; Back to login
          </Link>
        )}

        <div className="reset-footer">
          Secure password recovery
        </div>

      </div>

      <style jsx>{`
        .reset-screen {
          min-height: 100vh;
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 24px;
          background: linear-gradient(
            135deg,
            #f1e5fa,
            #fcebf0,
            #eef0fc
          );
          font-family: Arial, sans-serif;
        }

        .reset-card {
          width: 100%;
          max-width: 480px;
          box-sizing: border-box;
          padding: 36px;
          background: white;
          border-radius: 28px;
          box-shadow: 0 15px 50px rgba(80, 50, 110, 0.08);
        }

        .reset-brand {
          display: block;
          text-align: center;
          font-size: 32px;
          font-weight: 800;
          color: #29243b;
          text-decoration: none;
        }

        .reset-brand span {
          color: #9673ca;
        }

        .reset-tagline {
          text-align: center;
          font-size: 14px;
          color: #777;
          margin: 8px 0 28px;
        }

        .reset-icon {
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
          margin-bottom: 14px;
        }

        .reset-description {
          text-align: center;
          color: #777;
          font-size: 15px;
          line-height: 1.6;
        }

        .reset-email {
          text-align: center;
          color: #29243b;
          font-weight: 600;
          font-size: 14px;
          overflow-wrap: anywhere;
          margin-bottom: 26px;
        }

        label {
          display: block;
          color: #29243b;
          font-size: 15px;
          font-weight: 600;
          margin-bottom: 10px;
        }

        .otp-row {
          display: flex;
          gap: 9px;
          margin-bottom: 26px;
        }

        .otp-row input {
          flex: 1;
          width: 0;
          min-width: 0;
          height: 55px;
          box-sizing: border-box;
          text-align: center;
          font-size: 23px;
          font-weight: 600;
          color: #29243b;
          border: 1px solid #ddd6e5;
          border-radius: 12px;
          background: #faf8fc;
          outline: none;
        }

        .password-input {
          width: 100%;
          box-sizing: border-box;
          padding: 15px;
          font-size: 16px;
          color: #29243b;
          background: #faf8fc;
          border: 1px solid #ddd6e5;
          border-radius: 12px;
          outline: none;
        }

        .otp-row input:focus,
        .password-input:focus {
          border-color: #9673ca;
          box-shadow: 0 0 0 3px #eee5fa;
        }

        .password-hint {
          color: #888;
          font-size: 12px;
          margin: 8px 0 20px;
        }

        .show-password {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 18px;
          font-weight: 400;
          font-size: 14px;
          cursor: pointer;
        }

        .show-password input {
          accent-color: #9673ca;
        }

        .reset-button,
        .login-button {
          display: block;
          box-sizing: border-box;
          width: 100%;
          margin-top: 22px;
          padding: 16px;
          border: none;
          border-radius: 12px;
          background: #9673ca;
          color: white;
          text-align: center;
          text-decoration: none;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
        }

        .reset-button:hover:not(:disabled),
        .login-button:hover {
          background: #825eb9;
        }

        button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .resend-section {
          text-align: center;
          margin-top: 24px;
          color: #777;
          font-size: 14px;
        }

        .resend-button {
          border: none;
          background: transparent;
          color: #9673ca;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          padding: 10px;
        }

        .error-message {
          margin-top: 14px;
          padding: 12px;
          border-radius: 8px;
          background: #fff0f0;
          color: #b42318;
          font-size: 14px;
        }

        .success-message {
          margin-top: 18px;
          padding: 14px;
          border-radius: 10px;
          background: #e4f6ed;
          color: #237a50;
          font-size: 14px;
          text-align: center;
        }

        .back-link {
          display: block;
          text-align: center;
          margin-top: 22px;
          color: #9673ca;
          text-decoration: none;
          font-size: 15px;
          font-weight: 600;
        }

        .reset-footer {
          text-align: center;
          border-top: 1px solid #eee;
          padding-top: 20px;
          margin-top: 26px;
          color: #888;
          font-size: 13px;
        }

        @media (max-width: 480px) {
          .reset-screen {
            padding: 16px;
          }

          .reset-card {
            padding: 28px 20px;
          }

          h1 {
            font-size: 24px;
          }

          .otp-row {
            gap: 6px;
          }

          .otp-row input {
            height: 48px;
            font-size: 20px;
          }
        }
      `}</style>
    </main>
  );
}
