import type { Metadata } from "next";
import WelcomePage from "@/components/welcome/WelcomePage";

export const metadata: Metadata = {
  title: { absolute: "ORSMS — Smart School Management" },
  description:
    "ORSMS helps schools manage students, teachers, attendance, timetables, exams and report cards in one secure place.",
};

export default function WelcomeRoute() {
  return <WelcomePage />;
}
