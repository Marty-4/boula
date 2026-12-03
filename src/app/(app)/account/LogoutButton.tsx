"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  return (
    <button
      type="button"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          await api("/api/auth/logout", { method: "POST", body: {} });
        } finally {
          router.push("/");
          router.refresh();
        }
      }}
      className="btn btn-dark px-4 py-2.5 text-xs"
    >
      {loading ? "Déconnexion…" : "Se déconnecter"}
    </button>
  );
}
