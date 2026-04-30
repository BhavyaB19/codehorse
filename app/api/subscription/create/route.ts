import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import razorpay from "@/module/payment/config/razorpay";

/**
 * POST /api/subscription/create
 * 
 * Creates a Razorpay subscription for the authenticated user.
 * - Validates user session
 * - Checks if user already has an active subscription  
 * - Creates a Razorpay subscription using the plan ID from env
 * - Saves the razorpaySubscriptionId on the User record
 * - Returns subscriptionId + keyId for the frontend checkout modal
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

        // Check if user already has an active subscription
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
        });

        if (!user) {
            return NextResponse.json(
                { error: "User not found" },
                { status: 404 }
            );
        }

        if (user.subscriptionTier === "PRO" && user.subscriptionStatus === "ACTIVE") {
            return NextResponse.json(
                { error: "You already have an active subscription" },
                { status: 400 }
            );
        }

        const planId = process.env.RAZORPAY_PLAN_ID;
        if (!planId) {
            console.error("RAZORPAY_PLAN_ID is not configured");
            return NextResponse.json(
                { error: "Payment configuration error" },
                { status: 500 }
            );
        }

        // Create a Razorpay subscription
        const subscription = await razorpay().subscriptions.create({
            plan_id: planId,
            customer_notify: 1,
            total_count: 12, // 12 monthly billing cycles
            notes: {
                userId: session.user.id,
                userEmail: session.user.email,
            },
        });

        // Save the subscription ID on the user record
        await prisma.user.update({
            where: { id: session.user.id },
            data: {
                razorpaySubscriptionId: subscription.id,
            },
        });

        return NextResponse.json({
            subscriptionId: subscription.id,
            keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        });
    } catch (error) {
        console.error("Error creating subscription:", error);
        return NextResponse.json(
            { error: "Failed to create subscription" },
            { status: 500 }
        );
    }
}
