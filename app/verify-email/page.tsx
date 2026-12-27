
"use client";

import BackNav from "../components/BackNav";
import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function VerifyEmail() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const email = searchParams.get("email") || "";

  const [otp, setOtp] = useState<string[]>(Array(6).fill(""));
  const [timer, setTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (timer <= 0) return;

    const timeout = setTimeout(() => {
      setTimer((previous) => previous - 1);
    }, 1000);

    return () => clearTimeout(timeout);
  }, [timer]);

  function handleChange(index: number, value: string) {
    if (!/^\d?$/.test(value)) return;

    const updatedOtp = [...otp];
    updatedOtp[index] = value;

    setOtp(updatedOtp);
    setError("");

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();

    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pasted) return;

    const updatedOtp = Array(6).fill("");

    pasted.split("").forEach((digit, index) => {
      updatedOtp[index] = digit;
    });

    setOtp(updatedOtp);
    setError("");

    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();

    if (loading || verified || resending) return;

    setError("");
    setSuccess("");

    const code = otp.join("");

    if (!email) {
      setError("Email address is missing.");
      return;
    }

    if (code.length !== 6) {
      setError("Please enter the complete six-digit OTP.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/verify-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          otp: code,
        }),
      });

      const data = (await response.json()) as { success?: boolean; message?: string; };

      if (!response.ok || !data.success) {
        setError(data.message || "Verification failed.");
        return;
      }

      setVerified(true);
      setSuccess("Email verified successfully!");

    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resendOtp() {
    if (timer > 0 || resending || loading || verified) return;

    setError("");
    setSuccess("");

    if (!email) {
      setError("Email address is missing.");
      return;
    }

    setResending(true);

    try {
      const response = await fetch("/api/send-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = (await response.json()) as { success?: boolean; message?: string; };

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to send OTP.");
        return;
      }

      setSuccess("If eligible, a new code will be sent.");
      setTimer(60);
      setOtp(Array(6).fill(""));
      inputRefs.current[0]?.focus();

    } catch {
      setError("Unable to send OTP. Please try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="verification-page">
      <div className="verification-card">

        <BackNav><div className="brand">
          Shop<span>Split</span>
        </div></BackNav>

        <p className="tagline">Compare before you buy</p>

        <div className="mail-icon">&#9993;</div>

        <h1>{verified ? "You're verified!" : "Verify your email"}</h1>

        <p className="description">
          {verified
            ? "Your email address has been verified."
            : "Enter the six-digit verification code sent to"}
        </p>

        <p className="email">{email || "Email not provided"}</p>

        {!verified && (
          <form onSubmit={verifyOtp}>

            <div className="otp-container">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    inputRefs.current[index] = element;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  aria-label={`OTP digit ${index + 1}`}
                  value={digit}
                  disabled={loading || resending}
                  onChange={(e) =>
                    handleChange(index, e.target.value)
                  }
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Backspace" &&
                      !otp[index] &&
                      index > 0
                    ) {
                      inputRefs.current[index - 1]?.focus();
                    }
                  }}
                />
              ))}
            </div>

            {error && (
              <div className="error-message" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="success-message" role="status">
                {success}
              </div>
            )}

            <button
              type="submit"
              className="verify-button"
              disabled={loading || resending || !email}
            >
              {loading ? "Verifying..." : "Verify Email"}
            </button>

          </form>
        )}

        {verified ? (
          <>
            <div className="success-message" role="status">
              {success}
            </div>

            <button
              className="verify-button"
              onClick={() => router.push("/")}
            >
              Continue to ShopSplit
            </button>
          </>
        ) : (
          <div className="resend-section">
            <p>Didn't receive the code?</p>

            <button
              type="button"
              className="resend-button"
              disabled={timer > 0 || resending || loading || !email}
              onClick={resendOtp}
            >
              {resending
                ? "Sending..."
                : timer > 0
                ? `Resend OTP in ${timer}s`
                : "Resend OTP"}
            </button>
          </div>
        )}

        {!verified && (
          <button
            className="back-button"
            onClick={() => router.push("/register")}
          >
            &#8592; Back to registration
          </button>
        )}

        <div className="security">
          &#128274; Secure email verification
        </div>

      </div>

      <style jsx>{`
        .verification-page {
          min-height: 100vh;
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 24px;
          background: linear-gradient(
            135deg,
            #f0e5fa,
            #fce8ef,
            #e7f4f1
          );
          font-family: Arial, sans-serif;
          color: #30263e;
        }

        .verification-card {
          width: 100%;
          max-width: 480px;
          box-sizing: border-box;
          background: white;
          border-radius: 28px;
          padding: 40px;
          text-align: center;
          box-shadow: 0 15px 45px rgba(85, 56, 110, 0.09);
        }

        .brand { text-align: center; width: 100%;
          font-size: 32px;
          font-weight: 800;
        }

        .brand span {
          color: #9572ca;
        }

        .tagline {
          color: #888;
          font-size: 14px;
          margin-top: 8px;
        }

        .mail-icon {
          width: 76px;
          height: 76px;
          border-radius: 50%;
          background: #f0e8fa;
          color: #9572ca;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 36px;
          margin: 30px auto 20px;
        }

        h1 {
          font-size: 28px;
          margin-bottom: 12px;
        }

        .description {
          color: #777;
          font-size: 14px;
          line-height: 1.7;
        }

        .email {
          font-weight: 600;
          font-size: 14px;
          overflow-wrap: anywhere;
          margin: 10px 0 28px;
        }

        .otp-container {
          display: flex;
          justify-content: center;
          gap: 10px;
          margin-bottom: 24px;
        }

        .otp-container input {
          width: 48px;
          min-width: 0;
          height: 58px;
          box-sizing: border-box;
          text-align: center;
          font-size: 25px;
          font-weight: 600;
          color: #30263e;
          background: #faf8fc;
          border: 1.5px solid #ded5eb;
          border-radius: 12px;
          outline: none;
          transition: 0.2s;
        }

        .otp-container input:focus {
          border-color: #9572ca;
          box-shadow: 0 0 0 3px #eee5fa;
        }

        .verify-button {
          width: 100%;
          padding: 16px;
          border: none;
          border-radius: 12px;
          background: #9572ca;
          color: white;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
        }

        .verify-button:hover {
          background: #825bbd;
        }

        button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .resend-section {
          margin-top: 24px;
          font-size: 14px;
          color: #777;
        }

        .resend-button,
        .back-button {
          border: none;
          background: transparent;
          color: #9572ca;
          font-weight: 600;
          cursor: pointer;
          padding: 10px;
        }

        .back-button {
          margin-top: 18px;
        }

        .security {
          border-top: 1px solid #eee;
          padding-top: 20px;
          margin-top: 20px;
          color: #999;
          font-size: 12px;
        }

        .error-message {
          background: #fce8e8;
          color: #a83232;
          padding: 12px;
          border-radius: 8px;
          font-size: 13px;
          margin-bottom: 15px;
        }

        .success-message {
          background: #e5f6ed;
          color: #28734d;
          padding: 12px;
          border-radius: 8px;
          font-size: 13px;
          margin-bottom: 15px;
        }

        @media (max-width: 480px) {
          .verification-card {
            padding: 25px 18px;
          }

          .otp-container {
            gap: 6px;
          }

          .otp-container input {
            width: 40px;
            height: 50px;
            font-size: 21px;
          }
        }
      `}</style>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p>Loading verification page...</p>}>
      <VerifyEmail />
    </Suspense>
  );
}


