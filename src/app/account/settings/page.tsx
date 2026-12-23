import { AccountData } from "@/components/account/account-data";
import { AccountPanel } from "@/components/account/account-panel";
import { ColorVisionSettings } from "@/components/account/color-vision-settings";
import { ProfileSettings } from "@/components/account/profile-settings";

export default function SettingsPage() {
  return (
    <AccountPanel title="Settings">
      <ProfileSettings />
      <ColorVisionSettings />
      <AccountData />
    </AccountPanel>
  );
}
