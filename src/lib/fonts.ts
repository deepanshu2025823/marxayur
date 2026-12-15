import { Roboto } from "next/font/google";

/** Roboto — used by the admin panel, doctor panel and all sign-in screens (not the public site). */
export const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto", display: "swap" });

/** Class names that switch a subtree to Roboto (sets the CSS variable and scopes `.ui-roboto`). */
export const robotoScope = `${roboto.variable} ui-roboto`;
