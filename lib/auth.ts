import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import prisma from "./db";

const isHttps = (process.env.NEXT_PUBLIC_APP_BASE_URL?.startsWith("https"));

export const auth = betterAuth({
    baseURL: process.env.NEXT_PUBLIC_APP_BASE_URL || "http://localhost:3000",
    database: prismaAdapter(prisma, {
        provider: "postgresql", // or "mysql", "postgresql", ...etc
    }),
    socialProviders: {
        github: {
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET,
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
    }
});