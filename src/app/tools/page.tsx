import type { Metadata } from "next";
import { ToolLibrary } from "@/components/tool-library";
export const metadata: Metadata = { title: "Explore Trading Tools | Trader World AI" };
export default function ToolsPage() { return <div className="ai-landing ai-tools-public"><main className="ai-tools-container"><ToolLibrary /></main></div>; }
