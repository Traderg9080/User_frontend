import type { Metadata } from "next";
import { ContactPage } from "@/components/contact-page";

export const metadata: Metadata = {
  title: "Contact Us | Trader Bridge",
  description:
    "Contact Trader Bridge for product questions, platform support, and partnership enquiries.",
};

export default function ContactRoute() {
  return <ContactPage />;
}
