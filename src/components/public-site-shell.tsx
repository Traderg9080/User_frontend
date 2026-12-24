"use client";

import { usePathname } from "next/navigation";
import { SiteNavbar } from "@/components/site-navbar";

export function PublicSiteNavbar() {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return null;
  const currentPage = pathname === "/contact" ? "contact" : pathname === "/tools" ? "tools" : pathname === "/pricing" ? "pricing" : pathname === "/login" || pathname === "/forgot-password" ? "login" : pathname === "/register" ? "register" : "home";
  return <SiteNavbar currentPage={currentPage} />;
}
