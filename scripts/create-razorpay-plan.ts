/**
 * One-time script to create a monthly subscription plan in Razorpay.
 * 
 * Usage:
 *   npx tsx scripts/create-razorpay-plan.ts
 * 
 * After running, copy the plan ID from the console output and paste it
 * into your .env file as RAZORPAY_PLAN_ID=plan_xxxxx
 * 
 * You only need to run this ONCE per Razorpay account.
 */

import "dotenv/config";
import Razorpay from "razorpay";

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

async function createPlan() {
    try {
        const plan = await razorpay.plans.create({
            period: "monthly",
            interval: 1,
            item: {
                name: "CodeHorse Pro",
                amount: 49900, // ₹499 in paise (1 rupee = 100 paise)
                currency: "INR",
                description: "CodeHorse Pro monthly subscription — unlimited repos and reviews",
            },
        });

        console.log("✅ Plan created successfully!");
        console.log(`   Plan ID: ${plan.id}`);
        console.log(`   Name: ${plan.item.name}`);
        console.log(`   Amount: ₹${plan.item.amount as number / 100}/month`);
        console.log("");
        console.log(`👉 Add this to your .env file:`);
        console.log(`   RAZORPAY_PLAN_ID=${plan.id}`);
    } catch (error) {
        console.error("❌ Failed to create plan:", error);
        process.exit(1);
    }
}

createPlan();
