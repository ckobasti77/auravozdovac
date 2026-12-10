import { Footer } from "@/components/sites/auravozdovac/Footer";
import { Navbar } from "@/components/sites/auravozdovac/Navbar";
import { WhatsAppFloat } from "@/components/sites/auravozdovac/WhatsAppFloat";

export default function SrSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar locale="sr" />
      <main className="flex-1">{children}</main>
      <Footer locale="sr" />
      <WhatsAppFloat />
    </>
  );
}