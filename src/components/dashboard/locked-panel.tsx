import { Icon } from "@/components/ui/icon";

export function LockedPanel() {
  return (
    <div className="locked-panel" role="note">
      <Icon name="lock" size={22} />
      <p>{"You don't have permission to view this. Ask your team owner."}</p>
    </div>
  );
}
