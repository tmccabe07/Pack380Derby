"use client";

import React, { createContext, useContext, useMemo } from "react";
import type { Role } from "@/lib/api/auth";

interface AdminContextValue {
  /** True when the server says the saved password is the organizer's. */
  isAdmin: boolean;
  role: Role;
  /** Forgets the saved password and returns to the login screen. */
  logout(): void;
}

const AdminContext = createContext<AdminContextValue | undefined>(undefined);

/**
 * Provides the role the server reported for the logged-in password. This only
 * decides which controls to show; the API enforces the same rules.
 */
export const AdminProvider: React.FC<{
  role: Role;
  onLogout: () => void;
  children: React.ReactNode;
}> = ({ role, onLogout, children }) => {
  const value = useMemo<AdminContextValue>(
    () => ({ isAdmin: role === "organizer", role, logout: onLogout }),
    [role, onLogout],
  );
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
};

export function useAdminContext(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdminContext must be used within AdminProvider");
  return ctx;
}
