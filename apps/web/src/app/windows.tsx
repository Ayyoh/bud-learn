import { useNavigate, useSearch } from "@tanstack/react-router";
import { ProfileWindow } from "@/features/profile";
import { showWindow } from "@/lib/windows";
import { SettingsWindow } from "./settings-window";

/** The windows that the address can open over any page. */
export function Windows() {
  const { window, as = "me" } = useSearch({ from: "/_app" });
  const navigate = useNavigate();
  const close = () => void navigate({ to: ".", search: showWindow(), replace: true, resetScroll: false });
  return (
    <>
      <ProfileWindow open={window === "profile"} viewer={as} onClose={close} />
      <SettingsWindow open={window === "settings"} onClose={close} />
    </>
  );
}
