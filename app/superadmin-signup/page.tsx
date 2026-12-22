// An approved superadmin signs up: first their email, then (from the link sent
// to it) their name and password. See lib/server/accounts.ts.
import { AuthCard } from "@/components/AuthCard";
import { SignupForm } from "./SignupForm";

export default async function SuperAdminSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthCard>
      <SignupForm token={typeof token === "string" && token ? token : null} />
    </AuthCard>
  );
}
