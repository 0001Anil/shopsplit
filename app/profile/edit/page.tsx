
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: string;
  name: string;
  email: string;
};

type ApiResponse = {
  success?: boolean;
  user?: User | null;
  message?: string;
};

export default function EditProfile() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const response = await fetch("/api/me", {
          cache: "no-store",
          credentials: "same-origin",
        });

        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        const data = (await response.json()) as ApiResponse;

        if (!response.ok || !data.user) {
          throw new Error("Unable to load profile.");
        }

        setUser(data.user);
        setName(data.user.name);
      } catch {
        setError("Unable to load your profile. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !user) return;

    setError("");
    setMessage("");

    const cleanName = name.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      setError("Please enter a name between 2 and 80 characters.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: cleanName,
        }),
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      const data = (await response.json()) as ApiResponse;

      if (!response.ok || !data.success || !data.user) {
        setError(data.message || "Unable to update profile.");
        return;
      }

      setUser(data.user);
      setName(data.user.name);
      setMessage("Profile updated successfully!");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f8f5fb",
        padding: "30px 20px",
        color: "#332b40",
      }}
    >
      <div style={{ maxWidth: "650px", margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "35px",
          }}
        >
          <a
            href="/"
            style={{
              fontSize: "26px",
              fontWeight: 800,
              textDecoration: "none",
              color: "#332b40",
            }}
          >
            ShopSplit.
          </a>

          <a
            href="/profile"
            style={{
              background: "#eee6fa",
              color: "#8064ad",
              padding: "10px 18px",
              borderRadius: "30px",
              textDecoration: "none",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            ← My Account
          </a>
        </header>

        <section
          style={{
            background: "#ffffff",
            borderRadius: "26px",
            padding: "30px",
            boxShadow: "0 10px 40px rgba(80,50,110,0.06)",
          }}
        >
          <h1 style={{ fontSize: "30px", marginBottom: "8px" }}>
            Edit Profile
          </h1>

          <p style={{ color: "#71647e", marginBottom: "25px" }}>
            Manage your personal information.
          </p>

          {loading ? (
            <p>Loading your profile...</p>
          ) : !user ? (
            <p role="alert" style={{ color: "#b44b62" }}>
              {error || "Profile unavailable."}
            </p>
          ) : (
            <form onSubmit={saveProfile}>
              <div
                style={{
                  width: "90px",
                  height: "90px",
                  borderRadius: "50%",
                  background: "linear-gradient(135deg,#a889d4,#8064ad)",
                  color: "white",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "38px",
                  fontWeight: 700,
                  margin: "10px auto 30px",
                }}
              >
                {user.name.charAt(0).toUpperCase()}
              </div>

              <label
                htmlFor="full-name"
                style={{ fontWeight: 600 }}
              >
                Full Name
              </label>

              <input
                id="full-name"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setMessage("");
                  setError("");
                }}
                minLength={2}
                maxLength={80}
                autoComplete="name"
                required
                disabled={saving}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "14px",
                  border: "1px solid #ddd5e8",
                  borderRadius: "12px",
                  fontSize: "16px",
                  marginTop: "8px",
                  marginBottom: "22px",
                  color: "#332b40",
                }}
              />

              <label
                htmlFor="email-address"
                style={{ fontWeight: 600 }}
              >
                Email Address 🔒
              </label>

              <input
                id="email-address"
                type="email"
                value={user.email}
                readOnly
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "14px",
                  border: "1px solid #e5dfed",
                  background: "#f5f2f8",
                  color: "#71647e",
                  borderRadius: "12px",
                  fontSize: "15px",
                  marginTop: "8px",
                }}
              />

              <p
                style={{
                  fontSize: "12px",
                  color: "#71647e",
                  marginTop: "8px",
                  marginBottom: "25px",
                }}
              >
                Your registered email cannot be changed directly.
              </p>

              {error && (
                <p
                  role="alert"
                  style={{
                    background: "#fce8ed",
                    color: "#a83e57",
                    padding: "12px",
                    borderRadius: "10px",
                    marginBottom: "15px",
                  }}
                >
                  {error}
                </p>
              )}

              {message && (
                <p
                  role="status"
                  style={{
                    background: "#e3f4e9",
                    color: "#31734c",
                    padding: "12px",
                    borderRadius: "10px",
                    marginBottom: "15px",
                  }}
                >
                  ✓ {message}
                </p>
              )}

              <button
                type="submit"
                disabled={saving || name.trim() === user.name}
                style={{
                  width: "100%",
                  padding: "15px",
                  border: "none",
                  borderRadius: "14px",
                  background: "#9673ca",
                  color: "white",
                  fontSize: "16px",
                  fontWeight: 600,
                  cursor: saving || name.trim() === user.name
                    ? "not-allowed"
                    : "pointer",
                  opacity: saving || name.trim() === user.name
                    ? 0.65
                    : 1,
                }}
              >
                {saving ? "Saving changes..." : "Save Changes"}
              </button>

              <a
                href="/profile"
                style={{
                  display: "block",
                  textAlign: "center",
                  padding: "13px",
                  marginTop: "12px",
                  border: "1px solid #ddd5e8",
                  borderRadius: "14px",
                  color: "#8064ad",
                  textDecoration: "none",
                  fontWeight: 600,
                }}
              >
                Back to My Account
              </a>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
