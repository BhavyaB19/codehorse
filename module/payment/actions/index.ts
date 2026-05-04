"use server";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import getRazorpay from "../config/razorpay";
import { getRemainingLimits, updateUserTier } from "../lib/subscription";

export interface SubscriptionData {
    user: {
        id: string;
        name: string;
        email: string;
        subscriptionTier: string;
        subscriptionStatus: string | null;
        razorpayCustomerId: string | null;
        razorpaySubscriptionId: string | null;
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
    } | null;
}

/**
 * Fetches the current user's subscription data including tier, status, and usage limits.
 */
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
            razorpayCustomerId: user.razorpayCustomerId || null,
            razorpaySubscriptionId: user.razorpaySubscriptionId || null,
        }, 
        limits
    }
}

/**
 * Syncs subscription status with Razorpay.
 * Fetches the latest subscription state from Razorpay API and updates our DB accordingly.
 * 
 * Razorpay subscription statuses:
 * - created, authenticated, active, pending, halted, cancelled, completed, expired, paused
 */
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
    if (!user || !user.razorpaySubscriptionId) {
        return { success: false, message: "No Razorpay subscription found" };
    }

    try {
        const subscription = await getRazorpay().subscriptions.fetch(
            user.razorpaySubscriptionId
        );

        const status = subscription.status as string;

        // Map Razorpay status to our tier/status model
        if (status === "active" || status === "authenticated") {
            await updateUserTier(user.id, "PRO", "ACTIVE", subscription.id);
            return { success: true, status: "ACTIVE" };
        } else if (status === "cancelled") {
            await updateUserTier(user.id, "FREE", "CANCELED", subscription.id);
            return { success: true, status: "CANCELED" };
        } else if (status === "halted" || status === "completed" || status === "expired") {
            await updateUserTier(user.id, "FREE", "EXPIRED", subscription.id);
            return { success: true, status: "EXPIRED" };
        } else if (status === "paused") {
            await updateUserTier(user.id, user.subscriptionTier as any, "PAUSED" as any, subscription.id);
            return { success: true, status: "PAUSED" };
        } else if (status === "pending") {
            await updateUserTier(user.id, user.subscriptionTier as any, "ACTIVE", subscription.id);
            return { success: true, status: "PENDING" };
        }

        return { success: true, status: status?.toUpperCase() || "UNKNOWN" };
    } catch (error) {
        console.error("Error syncing subscription status:", error);
        return { success: false, message: "Failed to sync with Razorpay" };
    }
}