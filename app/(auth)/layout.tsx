import { AuthShell } from "@/components/AuthShell";

/** Shared by the pages around signing in, so the countdown keeps running from one to the next. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
