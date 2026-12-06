import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import prisma from "./db";

const isHttps = (process.env.NEXT_PUBLIC_APP_BASE_URL?.startsWith("https"));
const isProd = process.env.NODE_ENV === "production";

export const auth = betterAuth({
    baseURL: process.env.NEXT_PUBLIC_APP_BASE_URL || "http://localhost:3000",
    database: prismaAdapter(prisma, {
        provider: "postgresql", // or "mysql", "postgresql", ...etc
    }),
    socialProviders: {
        github: {
            clientId: isProd
                ? process.env.GITHUB_CLIENT_ID!
                : process.env.GITHUB_CLIENT_ID_DEV!,
            clientSecret: isProd
                ? process.env.GITHUB_CLIENT_SECRET!
                : process.env.GITHUB_CLIENT_SECRET_DEV!,
            scope: ['repo'],
        }
    }, 
    trustedOrigins: [
        "https://codehorse-ps8j.vercel.app",
        "http://localhost:3000",
        "https://thecate-mayme-unlingering.ngrok-free.dev",
        "http://thecate-mayme-unlingering.ngrok-free.dev",
    ],
    cookies: {
        secure: isHttps,
        sameSite: "lax",
    },
    session: {
        expiresIn: 60 * 60 * 24 * 15, // 15 days
        updateAge: 60 * 60 * 24,      // extend at most once a day while in use
    },
});