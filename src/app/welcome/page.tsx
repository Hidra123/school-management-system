import type { Metadata } from "next";
import WelcomePage from "@/components/welcome/WelcomePage";

export const metadata: Metadata = {
  title: { absolute: "TSC-smstz | Smart Education. Better Future." },
  description:
    "TSC-smstz — Smart Education. Better Future. A digital school management platform for students, teachers, attendance, results and school communication.",
};

export default function WelcomeRoute() {
  return <WelcomePage />;
}
