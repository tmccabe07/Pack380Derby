"use client";

import React, { useCallback, useEffect, useState } from "react";
import Login from "@/components/Login";
import { AdminProvider } from "@/context/AdminContext";
import { fetchRole, InvalidPasswordError, type Role } from "@/lib/api/auth";
import {
  clearSessionPassword,
  getSessionPassword,
  setSessionPassword,
} from "@/lib/auth/session";

interface Props {
  children: React.ReactNode;
}

/**
 * Shows the login screen until the server accepts a password, then renders
 * the app with the role the server reported for it.
 */
export default function SessionGate({ children }: Props) {
  // undefined while checking a saved password, null when logged out.
  const [role, setRole] = useState<Role | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getSessionPassword()) {
      setRole(null);
      return;
    }
    // Re-check the saved password: it may have been changed on the server.
    fetchRole()
      .then(setRole)
      .catch((e) => {
        if (e instanceof InvalidPasswordError) clearSessionPassword();
        else setError("Can't reach the server. Try again.");
        setRole(null);
      });
  }, []);

  const handleLogin = async (pw: string) => {
    if (!pw) {
      setError("Password required");
      return;
    }
    try {
      const newRole = await fetchRole(pw);
      setSessionPassword(pw, newRole);
      setRole(newRole);
      setError(null);
    } catch (e) {
      setError(
        e instanceof InvalidPasswordError
          ? "Incorrect password"
          : "Can't reach the server. Try again.",
      );
    }
  };

  const handleLogout = useCallback(() => {
    clearSessionPassword();
    setRole(null);
  }, []);

  if (role === undefined) return null;
  if (role === null) {
    return <Login onLogin={handleLogin} error={error || undefined} />;
  }

  return (
    <AdminProvider role={role} onLogout={handleLogout}>
      {children}
    </AdminProvider>
  );
}
