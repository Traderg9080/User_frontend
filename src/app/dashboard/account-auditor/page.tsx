import type { Metadata } from "next";
import AccountAuditor from "@/components/dashboard/account-auditor/AccountAuditor";

export const metadata: Metadata = {
  title: "Account Auditor | Trader Bridge",
  description: "Your Trader Bridge account auditor workspace.",
};

export default function AccountAuditorRoute() {
  return <AccountAuditor />;
}
