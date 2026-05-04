import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import crypto from "crypto";

/**
 * POST /api/subscription/verify
 * 
 * Verifies the Razorpay payment signature after the checkout modal completes.
 * This prevents users from spoofing a successful payment on the frontend.
 * 
 * Flow:
 * 1. Frontend sends razorpay_payment_id, razorpay_subscription_id, razorpay_signature
 * 2. We compute HMAC-SHA256(payment_id + "|" + subscription_id) using our key_secret
 * 3. Compare with the signature from Razorpay
 * 4. On match: activate the subscription in our DB
 */
export async function POST(req: NextRequest) {
    try {
        const session = await auth.api.getSession({
            headers: req.headers,
        });

        if (!session?.user) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const body = await req.json();
        const {
            razorpay_payment_id,
            razorpay_subscription_id,
            razorpay_signature,
        } = body;

        if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
            return NextResponse.json(
                { error: "Missing required payment fields" },
                { status: 400 }
            );
        }

        // Verify signature
        const keySecret = process.env.RAZORPAY_KEY_SECRET!;
        const generatedSignature = crypto
            .createHmac("sha256", keySecret)
            .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
            .digest("hex");

        if (generatedSignature !== razorpay_signature) {
            console.error("Razorpay signature verification failed");
            return NextResponse.json(
                { error: "Payment verification failed" },
                { status: 400 }
            );
        }

        // Signature is valid — activate the subscription
        await prisma.user.update({
            where: { id: session.user.id },
            data: {
                subscriptionTier: "PRO",
                subscriptionStatus: "ACTIVE",
                razorpaySubscriptionId: razorpay_subscription_id,
            },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error verifying payment:", error);
        return NextResponse.json(
            { error: "Payment verification failed" },
            { status: 500 }
        );
    }
}
