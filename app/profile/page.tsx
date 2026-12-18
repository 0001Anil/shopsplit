
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: string;
  name: string;
  email: string;
};

export default function ProfilePage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const response = await fetch("/api/me", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load profile.");
        }

       const data = (await response.json()) as {
  success: boolean;
  authenticated: boolean;
  user: User | null;
};

        if (!data.user) {
          router.replace("/login");
          return;
        }

        setUser(data.user);
      } catch {
        setError("Unable to load your profile. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [router]);

  if (loading) {
    return (
      <main style={{ padding: "50px", textAlign: "center" }}>
        Loading your profile...
      </main>
    );
  }

  if (error) {
    return (
      <main style={{ padding: "50px", textAlign: "center" }}>
        <p>{error}</p>
        <a href="/profile">Try again</a>
      </main>
    );
  }

  if (!user) return null;

  const cards = [
    {
      icon: "🪙",
      title: "My SplitCoins",
      description: "Your shopping rewards and wallet",
      color: "#fff3db",
    },
    {
      icon: "♡",
      title: "My Wishlist",
      description: "Save your favourite products",
      color: "#fce7ef",
    },
    {
      icon: "👤",
      title: "Edit Profile",
      description: "Manage your personal information",
      color: "#eae3fa",
    },
    {
      icon: "🔒",
      title: "Account Security",
      description: "Manage your password and security",
      color: "#e4f3eb",
    },
  ];

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#faf7fc",
        padding: "30px 20px 60px",
        color: "#332b40",
      }}
    >
      <div style={{ maxWidth: "1050px", margin: "auto" }}>
        <nav
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "35px",
            flexWrap: "wrap",
            gap: "15px",
          }}
        >
          <a
            href="/"
            style={{
              fontSize: "26px",
              fontWeight: 800,
              color: "#332b40",
              textDecoration: "none",
            }}
          >
            ShopSplit<span style={{ color: "#9673ca" }}>.</span>
          </a>

          <a
            href="/"
            style={{
              background: "#eee6fa",
              color: "#8064ad",
              padding: "10px 20px",
              borderRadius: "30px",
              textDecoration: "none",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            ← Back to shopping
          </a>
        </nav>

        <p
          style={{
            color: "#9673ca",
            fontSize: "12px",
            fontWeight: 700,
            letterSpacing: "3px",
          }}
        >
          YOUR PERSONAL SHOPPING SPACE
        </p>

        <h1 style={{ fontSize: "36px", marginBottom: "25px" }}>
          My Account
        </h1>

        <section
          style={{
            background:
              "linear-gradient(120deg, #eae2fa, #fce8ef, #e9edfc)",
            padding: "35px",
            borderRadius: "26px",
            display: "flex",
            alignItems: "center",
            gap: "25px",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              width: "85px",
              height: "85px",
              borderRadius: "50%",
              background: "#9673ca",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "36px",
              fontWeight: 700,
            }}
          >
            {user.name.charAt(0).toUpperCase()}
          </div>

          <div style={{ overflowWrap: "anywhere" }}>
            <h2 style={{ fontSize: "28px", margin: "0 0 8px" }}>
              Welcome, {user.name}! ✨
            </h2>

            <p style={{ color: "#71647e", margin: "0 0 12px" }}>
              {user.email}
            </p>

            <span
              style={{
                background: "#ffffff",
                color: "#8064ad",
                padding: "7px 14px",
                borderRadius: "20px",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              ShopSplit Member
            </span>
          </div>
        </section>

        <h2 style={{ margin: "35px 0 20px" }}>
          Your Account
        </h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "20px",
          }}
        >
          {cards.map((card) => (
            <div
              key={card.title}
              onClick={() => {
  if (card.title === "Edit Profile") {
    window.location.href = "/profile/edit";
  }
}}
role={card.title === "Edit Profile" ? "link" : undefined}
tabIndex={card.title === "Edit Profile" ? 0 : undefined}
onKeyDown={(event) => {
  if (card.title === "Edit Profile" && event.key === "Enter") {
    window.location.href = "/profile/edit";
  }
}}
              style={{
                background: card.color,
                cursor: card.title === "Edit Profile" ? "pointer" : "default",
                padding: "25px",
                borderRadius: "22px",
                minHeight: "170px",
              }}
            >
              <div style={{ fontSize: "32px" }}>
                {card.icon}
              </div>

              <h3 style={{ margin: "15px 0 8px" }}>
                {card.title}
              </h3>

              <p
                style={{
                  fontSize: "14px",
                  color: "#71647e",
                  lineHeight: 1.6,
                }}
              >
                {card.description}
              </p>

              <span
                style={{
                  display: "inline-block",
                  background: "#ffffff",
                  color: "#8064ad",
                  borderRadius: "20px",
                  padding: "6px 12px",
                  fontSize: "11px",
                  fontWeight: 600,
                }}
              >
               {card.title === "Edit Profile" ? "EDIT NOW →" : "COMING SOON"}
              </span>
            </div>
          ))}
        </div>

        <section
          style={{
            marginTop: "30px",
            background: "#ffffff",
            padding: "25px",
            borderRadius: "22px",
            border: "1px solid #eee7f3",
          }}
        >
          <h2>Recent Activity</h2>
          <p style={{ color: "#71647e", fontSize: "14px" }}>
            Your shopping and reward activities will appear
            here once activity tracking is available.
          </p>
        </section>

        <footer
          style={{
            textAlign: "center",
            marginTop: "40px",
            color: "#968aa3",
            fontSize: "13px",
          }}
        >
          ShopSplit · Shop smarter. Save more.
        </footer>
      </div>
    </main>
  );
}
