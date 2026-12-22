import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Log in",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  return (
    <div>
      {params.error && (
        <div className="mx-auto max-w-md px-4 pt-8">
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {params.error}
          </div>
        </div>
      )}
      <AuthForm mode="login" nextPath={params.next} />
    </div>
  );
}
