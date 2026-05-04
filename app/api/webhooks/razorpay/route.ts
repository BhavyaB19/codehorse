import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/lib/db";

/**
 * POST /api/webhooks/razorpay
 * 
 * Handles asynchronous Razorpay webhook events for subscription lifecycle management.
 * These webhooks are the source of truth for subscription status — more reliable than 
 * frontend callbacks since they're server-to-server.
 * 
 * Webhook events handled:
 * - subscription.activated  → tier=PRO, status=ACTIVE
 * - subscription.charged    → tier=PRO, status=ACTIVE (renewal)
 * - subscription.pending    → status=PENDING
 * - subscription.halted     → tier=FREE, status=EXPIRED
 * - subscription.cancelled  → tier=FREE, status=CANCELED
 * - subscription.completed  → tier=FREE, status=EXPIRED
 * - subscription.paused     → status=PAUSED
 * - subscription.resumed    → status=ACTIVE
 * 
 * Setup: Configure this URL in Razorpay Dashboard → Webhooks
 * URL: https://your-domain.com/api/webhooks/razorpay
 */
export async function POST(req: NextRequest) {
    try {
        const rawBody = await req.text();
        const signature = req.headers.get("x-razorpay-signature");

        if (!signature) {
            return NextResponse.json(
                { error: "Missing signature" },
                { status: 400 }
            );
        }

        // Verify webhook signature
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET!;
        const expectedSignature = crypto
            .createHmac("sha256", webhookSecret)
            .update(rawBody)
            .digest("hex");

        if (expectedSignature !== signature) {
            console.error("Razorpay webhook signature verification failed");
            return NextResponse.json(
                { error: "Invalid signature" },
                { status: 400 }
            );
        }

        const payload = JSON.parse(rawBody);
        const event = payload.event;
        const subscriptionEntity = payload.payload?.subscription?.entity;

        if (!subscriptionEntity) {
            // Not a subscription event, acknowledge it
            return NextResponse.json({ received: true });
        }

        const razorpaySubscriptionId = subscriptionEntity.id;

        // Find the user by their Razorpay subscription ID
        const user = await prisma.user.findFirst({
            where: { razorpaySubscriptionId },
        });

        if (!user) {
            console.warn(
                `Webhook received for unknown subscription: ${razorpaySubscriptionId}`
            );
            // Return 200 to prevent Razorpay from retrying
            return NextResponse.json({ received: true });
        }

        // Map Razorpay events to our subscription state
        switch (event) {
            case "subscription.activated":
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "PRO",
                        subscriptionStatus: "ACTIVE",
                    },
                });
                break;

            case "subscription.charged":
                // Successful renewal payment
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "PRO",
                        subscriptionStatus: "ACTIVE",
                    },
                });
                break;

            case "subscription.pending":
                // Payment failed, retries may follow
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionStatus: "PENDING",
                    },
                });
                break;

            case "subscription.halted":
                // All retries exhausted
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "FREE",
                        subscriptionStatus: "EXPIRED",
                    },
                });
                break;

            case "subscription.cancelled":
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "FREE",
                        subscriptionStatus: "CANCELED",
                    },
                });
                break;

            case "subscription.completed":
                // All billing cycles completed
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "FREE",
                        subscriptionStatus: "EXPIRED",
                    },
                });
                break;

            case "subscription.paused":
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionStatus: "PAUSED",
                    },
                });
                break;

            case "subscription.resumed":
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        subscriptionTier: "PRO",
                        subscriptionStatus: "ACTIVE",
                    },
                });
                break;

            default:
                console.log(`Unhandled Razorpay webhook event: ${event}`);
        }

        return NextResponse.json({ received: true });
    } catch (error) {
        console.error("Error processing Razorpay webhook:", error);
        return NextResponse.json(
            { error: "Webhook processing failed" },
            { status: 500 }
        );
    }
}
