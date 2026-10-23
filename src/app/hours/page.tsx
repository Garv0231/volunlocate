import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { HourTracker } from "@/components/hour-tracker";

export const metadata: Metadata = {
  title: "Volunteer hours",
  description: "Keep a private, self-reported log of your volunteer hours in this browser.",
};

export default function HoursPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <section className="pt-14 pb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Volunteer hours</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Keep track of the time you volunteer, see your totals, and work toward a goal.
        </p>
        <div className="mt-6 flex max-w-3xl items-start gap-3 rounded-2xl border border-line bg-surface-muted px-4 py-4 text-sm text-muted sm:px-5">
          <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
          <div className="space-y-2">
            <p>
              <strong className="font-semibold text-ink">Your log is self-reported and stays in this browser.</strong>{" "}
              Entries are stored only on this device. VolunLocate doesn&apos;t send them anywhere, and
              doesn&apos;t verify or certify hours. If your school or program needs proof, ask the organization
              you volunteered with to confirm your hours.
            </p>
            <p>
              Clearing your browser data, using private browsing, or switching to another browser or device can
              erase your entries or leave them behind. Download a backup now and then to keep a copy.
            </p>
          </div>
        </div>
      </section>
      <HourTracker />
    </div>
  );
}
