import { createFileRoute } from "@tanstack/react-router";
import { NameForm, SignOut } from "@/features/auth";
import { ListedSetting, UsernameSettings } from "@/features/friends";
import { LearningForm, PrivacyForm } from "@/features/profile";
import { PageBud } from "@/features/rewards";
import { ThemePicker } from "@/features/theme";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Settings
        <PageBud holding="wrench" />
      </h1>
      <section className="mt-10 max-w-md">
        <h2 className="mb-4 font-medium">Profile</h2>
        <NameForm />
        <div className="mt-6">
          <UsernameSettings />
        </div>
      </section>
      <section className="mt-12 max-w-md">
        <h2 className="mb-4 font-medium">How you learn</h2>
        <LearningForm />
      </section>
      <section id="privacy" className="mt-12 max-w-md scroll-mt-20">
        <h2 className="mb-2 font-medium">Who can see your profile</h2>
        <PrivacyForm />
        <ListedSetting />
      </section>
      <section className="mt-12 max-w-md">
        <h2 className="mb-4 font-medium">Theme</h2>
        <ThemePicker />
      </section>
      <section className="mt-12 max-w-md border-t pt-8">
        <h2 className="mb-4 font-medium">Sign out</h2>
        <SignOut />
      </section>
    </>
  );
}
