"use server";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { polarClient } from "../config/polar";
import { getRemainingLimits, updateUserTier } from "../lib/subscription";

export interface SubscriptionData {
    user: {
        id: string;
        name: string;
        email: string;
        subscriptionTier: string;
        subscriptionStatus: string | null;
        polarCustomerId: string | null;
        polarSubscriptionId: string | null;
    } | null;
    limits: {
        tier: "FREE" | "PRO";
        repositories: {
            current: number;
            limit: number | null;
            canAdd: boolean;
        },
        reviews: {
            [repositoryId: string]: {
                current: number;
                limit: number | null;
                canAdd: boolean;
            }
        }
    }
}

export const getSubscriptionData = async (): Promise<SubscriptionData> => {
    const session = await auth.api.getSession({ 
        headers: await headers()
    });
    if (!session?.user) {
        return { user: null, limits: null };
    }

    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
    })
    if (!user) {
        return { user: null, limits: null };
    }
    const limits = await getRemainingLimits(user.id);

    return {
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            subscriptionTier: user.subscriptionTier || "FREE",
            subscriptionStatus: user.subscriptionStatus || null,
            polarCustomerId: user.polarCustomerId || null,
            polarSubscriptionId: user.polarSubscriptionId || null,
        }, 
        limits
    }
}

export const syncSubscriptionStatus = async() => {
    const session = await auth.api.getSession({
        headers: await headers()
    })
    if (!session?.user) {
        throw new Error("Unauthorized");
    }

    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
    })
    if (!user || !user.polarCustomerId) {
        return { success: false, message: "No Polar customer ID found" };
    }

    try {
        const result = await polarClient.subscriptions.list({
            customerId: user.polarCustomerId,
        })
        const subscriptions = result.result?.items || [];

        // Find the most relevant subscriptions (active or most recent)
        const activeSub = subscriptions.find((sub : any) => sub.status === "ACTIVE");
        const latestSub = subscriptions[0]; // Assuming API returns sorted or we sort them

        if (activeSub) {
            await updateUserTier(user.id, "PRO", "ACTIVE", activeSub.id);
            return { success: true, status: "ACTIVE" };
        } else if (latestSub) {
            const status = latestSub.status === "canceled" ? "CANCELED" : "EXPIRED";
            if (latestSub.status !== 'active') {
                await updateUserTier(user.id, "FREE", status, latestSub.id);
            }
            return { success: true, status: status };
        }
        return { success: true, status: "NO_SUBSCRIPTION" };
    } catch (error) {
        console.error("Error syncing subscription status:", error);
        return { success: false, message: "Failed to sync with polar" };
    }
}