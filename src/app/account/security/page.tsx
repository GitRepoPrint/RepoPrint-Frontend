import { AccountPanel } from "@/components/account/account-panel";
import { SecuritySettings } from "@/components/account/security-settings";

export default function SecurityPage() {
  return <AccountPanel title="Security"><SecuritySettings /></AccountPanel>;
}
