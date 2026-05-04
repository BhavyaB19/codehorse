"use server";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import razorpay from "../config/razorpay";

/**
 * Cancels the authenticated user's Razorpay subscription.
 * 
 * This calls the Razorpay API to cancel the subscription at the end of
 * the current billing cycle (cancel_at_cycle_end), then updates the user's
 * subscription status in our database.
 */
export const cancelSubscription = async () => {
    const session = await auth.api.getSession({
        headers: await headers(),
    });

    if (!session?.user) {
        throw new Error("Unauthorized");
    }

    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
    });

    if (!user || !user.razorpaySubscriptionId) {
        return { success: false, message: "No active subscription found" };
    }

    try {
        // Cancel at end of current billing cycle so user retains access until then
        await razorpay().subscriptions.cancel(user.razorpaySubscriptionId, false);

        // Update our DB
        await prisma.user.update({
            where: { id: session.user.id },
            data: {
                subscriptionTier: "FREE",
                subscriptionStatus: "CANCELED",
            },
        });

        return { success: true };
    } catch (error) {
        console.error("Error cancelling subscription:", error);
        return { success: false, message: "Failed to cancel subscription" };
    }
};
