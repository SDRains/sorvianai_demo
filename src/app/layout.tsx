import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sorvian AI",
  description: "Middleware to protect you in the age of AI",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
    >
      <body className="">{children}</body>
    </html>
  );
}
