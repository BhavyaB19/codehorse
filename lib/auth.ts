import { betterAuth} from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import prisma from "./db";
import { polar, checkout, portal, usage, webhooks } from "@polar-sh/better-auth"
import { polarClient } from "@/module/payment/config/polar";
import { updatePolarCustomerId, updateUserTier } from "@/module/payment/lib/subscription";

const isHttps = (process.env.NEXT_PUBLIC_APP_BASE_URL?.startsWith("https"));
const isProd = process.env.NODE_ENV === "production";

export const auth = betterAuth({
    baseURL: process.env.NEXT_PUBLIC_APP_BASE_URL || "http://localhost:3000",
    database: prismaAdapter(prisma, {
        provider: "postgresql", // or "mysql", "postgresql", ...etc
    }),
    socialProviders: {
        github: {
            clientId: isProd ? process.env.GITHUB_CLIENT_ID! : process.env.GITHUB_CLIENT_ID_DEV!,
            clientSecret: isProd ? process.env.GITHUB_CLIENT_SECRET! : process.env.GITHUB_CLIENT_SECRET_DEV!    ,
            scope: ['repo'],
        }
    }, 
    trustedOrigins: [
        "http://localhost:3000",
        "https://thecate-mayme-unlingering.ngrok-free.dev",
        "http://thecate-mayme-unlingering.ngrok-free.dev",
    ],
    cookies: {
        secure: isHttps,
        sameSite: "lax",
    },
    plugins: [
         polar({ 
            client: polarClient, 
            createCustomerOnSignUp: true, 
            use: [ 
                checkout({ 
                    products: [ 
                        { 
                            productId: "78ffc362-f68e-4e81-8a71-5112ae446c5b", // ID of Product from Polar Dashboard
                            slug: "Codehorse" // Custom slug for easy reference in Checkout URL, e.g. /checkout/pro
                        } 
                    ], 
                    successUrl: process.env.POLAR_SUCCESS_URL || "/dashboard/subscription?success=true", 
                    authenticatedUsersOnly: true
                }), 
                portal({
                    returnUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000/dashboard",
                }),
                usage(),
                webhooks({
                    secret: process.env.POLAR_WEBHOOK_SECRET!,
                    onSubscriptionActive: async(payload) => {
                        const customerId = payload.data.customerId
                        const user = await prisma.user.findUnique({
                            where: {
                                polarCustomerId: customerId
                            }
                        })
                        if (user) {
                            await updateUserTier(user.id, 'PRO', 'ACTIVE', payload.data.id);
                        }
                    },
                    onSubscriptionCanceled: async(payload) => {
                        const customerId = payload.data.customerId
                        const user = await prisma.user.findUnique({
                            where: {
                                polarCustomerId: customerId
                            }
                        })
                        if (user) {
                            await updateUserTier(user.id, user.subscriptionTier as any, "CANCELED");
                        }
                    },
                    onSubscriptionRevoked: async(payload) => {
                        const customerId = payload.data.customerId
                        const user = await prisma.user.findUnique({
                            where: {
                                polarCustomerId: customerId
                            }
                        })
                        if (user) {
                            await updateUserTier(user.id, "FREE", "EXPIRED");
                        }
                    },
                    onOrderPaid: async() => {

                    },
                    onCustomerCreated: async(payload) => {
                        const user = await prisma.user.findUnique({
                            where: {
                                email: payload.data.email
                            }
                        })
                        if (user) {
                            await updatePolarCustomerId(user.id, payload.data.id);
                        }
                    },
                })
            ], 
        }) 
    ]
});