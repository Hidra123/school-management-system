import type { Metadata } from "next";
import WelcomePage from "@/components/welcome/WelcomePage";

export const metadata: Metadata = {
  title: { absolute: "ShuleHub — Smart School Management" },
  description:
    "ShuleHub helps schools manage students, teachers, attendance, timetables, exams and report cards in one secure place.",
};

export default function WelcomeRoute() {
  return <WelcomePage />;
}
