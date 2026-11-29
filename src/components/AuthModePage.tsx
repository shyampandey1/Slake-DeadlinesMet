"use client";

import { useEffect } from "react";
import { redirect, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import LoginForm from "@/components/LoginForm";
import SignupForm from "@/components/SignupForm";
import { Card } from "@/components/ui/card";

export function AuthModePage({ mode }: { mode: "login" | "signup" }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) redirect("/");
  }, [user, loading]);

  if (loading || user) {
    return <div className="flex min-h-screen items-center justify-center">Loading...</div>;
  }

  const Form = mode === "login" ? LoginForm : SignupForm;
  return (
    <main className="container mx-auto flex min-h-screen flex-col items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <Form onBack={() => router.push("/auth")} />
      </Card>
    </main>
  );
}
