import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "mxmry",
  description: "Your private space for writing and memories.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
