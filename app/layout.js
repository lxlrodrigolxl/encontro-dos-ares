import { Sora, Public_Sans } from "next/font/google";
import "./globals.css";

const sora = Sora({ subsets: ["latin"], variable: "--font-sora" });
const body = Public_Sans({ subsets: ["latin"], variable: "--font-body" });

export const metadata = {
  title: "Encontro dos Ares | Manaus",
  description: "Clima e qualidade do ar em Manaus, por zona",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={`${sora.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
