"use client";

import Layout from "@/components/Layout";
import CarList from "@/components/cars/CarList";
import RegistrationForm from "@/components/registration/RegistrationForm";
import { useState } from "react";
import { useAdmin } from "@/hooks/useAdmin";

export default function CarsPage() {
  const { isAdmin } = useAdmin();
  const [showRegistration, setShowRegistration] = useState(false);
  // Bumping the key remounts CarList so it reloads after a registration.
  const [listKey, setListKey] = useState(0);
  return (
    <Layout>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Registered Cars</h1>
        {isAdmin && (
          <button
            onClick={() => setShowRegistration(true)}
            className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
          >
            Add car
          </button>
        )}
      </div>

      {isAdmin && showRegistration && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          {/* Optional dim overlay behind content (remove if pure white desired) */}
          <button
            className="absolute top-3 right-4 text-3xl leading-none text-gray-500 hover:text-gray-700"
            onClick={() => setShowRegistration(false)}
            aria-label="Close registration"
          >
            &times;
          </button>
          <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-6xl w-full mx-auto">
            <RegistrationForm
              onRegistered={() => {
                setShowRegistration(false);
                setListKey((k) => k + 1);
              }}
            />
          </div>
        </div>
      )}
      <CarList key={listKey} />
    </Layout>
  );
}
