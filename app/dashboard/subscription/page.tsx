"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Check, X, Loader2, RefreshCw, CreditCard, Sparkles, Shield, Zap } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { toast } from "sonner"
import { getSubscriptionData, syncSubscriptionStatus } from "@/module/payment/actions";
import { cancelSubscription } from "@/module/payment/actions/cancel";
import { Spinner } from "@/components/ui/spinner";
import Script from "next/script";

declare global {
    interface Window {
        Razorpay: any;
    }
}

const PLAN_FEATURES = {
    free: [
        { name: "Up to 5 repositories", included: true },
        { name: "Up to 5 reviews per repository", included: true },
        { name: "Basic code reviews", included: true },
        { name: "Community support", included: true },
        { name: "Advanced analytics", included: false },
        { name: "Priority support", included: false },
    ],
    pro: [
        { name: "Unlimited repositories", included: true },
        { name: "Unlimited reviews", included: true },
        { name: "Advanced code reviews", included: true },
        { name: "Email support", included: true },
        { name: "Advanced analytics", included: true },
        { name: "Priority support", included: true },
    ]
}

export default function SubscriptionPage() {
    const [checkoutLoading, setCheckoutLoading] = useState(false);
    const [cancelLoading, setCancelLoading] = useState(false);
    const [syncLoading, setSyncLoading] = useState(false);
    const searchParams = useSearchParams();
    const success = searchParams.get("success");

    const {data, isLoading, error, refetch} = useQuery({
        queryKey: ["subscription-data"],
        queryFn: getSubscriptionData,
        refetchOnWindowFocus: true
    })

    useEffect(() => {
        if (success === "true") {
            const sync = async() => {
                try {
                    await syncSubscriptionStatus();
                    refetch();
                } catch (error) {
                    console.error("Failed to sync subscription status:", error);
                }
            }
            sync();
        }
    }, [success, refetch])

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-100">
                <Spinner/>
            </div>
        )
    }
    if (error) {
        return (
            <div className="space-y-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Subscription Plans</h1>
                    <p className="text-muted-foreground">Failed to load subscription data</p>
                </div>
                <Alert variant="destructive">
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>
                        Failed to load subscription data. Please try again.
                        <Button variant="outline" size="sm" className="ml-4" onClick={() => refetch()}>
                            Retry
                        </Button>
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    if (!data?.user) {
        return (
            <div className="space-y-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Subscription Plans</h1>
                    <p className="text-muted-foreground">Please sign in to view subscription options</p>
                </div>
            </div>
        )
    }

    const currentTier = data.user.subscriptionTier as "FREE" | "PRO";
    const isPro = currentTier === "PRO";
    const isActive = data.user.subscriptionStatus === "ACTIVE";

    const handleSync = async() => {
        try {
            setSyncLoading(true);
            const result = await syncSubscriptionStatus();
            if (result.success) {
                toast.success("Subscription status synced successfully");
                refetch();
            } else {
                toast.error(result.message || "Failed to sync subscription status");
            }
        } catch (error) {
            toast.error("Failed to sync subscription status");
        } finally {
            setSyncLoading(false);
        }
    }

    /**
     * Razorpay Checkout Flow:
     * 1. Call our API to create a Razorpay subscription → get subscriptionId
     * 2. Open Razorpay checkout modal with the subscriptionId
     * 3. On success, send payment details to our verify API
     * 4. Refetch subscription data to reflect the change
     */
    const handleUpgrade = async() => {
        try {
            setCheckoutLoading(true);

            // Step 1: Create subscription on backend
            const response = await fetch("/api/subscription/create", {
                method: "POST",
            });

            if (!response.ok) {
                const errorData = await response.json();
                toast.error(errorData.error || "Failed to initiate checkout");
                return;
            }

            const { subscriptionId, keyId } = await response.json();

            // Step 2: Open Razorpay checkout modal
            const options = {
                key: keyId,
                subscription_id: subscriptionId,
                name: "CodeHorse",
                description: "Pro Monthly Subscription",
                handler: async (response: {
                    razorpay_payment_id: string;
                    razorpay_subscription_id: string;
                    razorpay_signature: string;
                }) => {
                    // Step 3: Verify payment on backend
                    try {
                        const verifyResponse = await fetch("/api/subscription/verify", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(response),
                        });

                        if (verifyResponse.ok) {
                            toast.success("Subscription activated successfully!");
                            refetch();
                        } else {
                            toast.error("Payment verification failed. Please contact support.");
                        }
                    } catch {
                        toast.error("Payment verification failed. Please contact support.");
                    }
                },
                prefill: {
                    name: data.user?.name,
                    email: data.user?.email,
                },
                theme: {
                    color: "#6366f1",
                },
                modal: {
                    ondismiss: () => {
                        setCheckoutLoading(false);
                    },
                },
            };

            const razorpayInstance = new window.Razorpay(options);
            razorpayInstance.open();
        } catch (error) {
            console.error("Failed to initiate checkout:", error);
            toast.error("Failed to initiate checkout. Please try again.");
        } finally {
            setCheckoutLoading(false);
        }
    }

    const handleCancelSubscription = async() => {
        try {
            setCancelLoading(true);
            const result = await cancelSubscription();
            if (result.success) {
                toast.success("Subscription cancelled successfully");
                refetch();
            } else {
                toast.error(result.message || "Failed to cancel subscription");
            }
        } catch (error) {
            toast.error("Failed to cancel subscription");
        } finally {
            setCancelLoading(false);
        }
    }

    return (
        <>
            <Script 
                src="https://checkout.razorpay.com/v1/checkout.js" 
                strategy="lazyOnload" 
            />
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight">Subscription Plans</h1>
                        <p className="text-muted-foreground">Choose the perfect plan for your needs</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleSync} disabled={syncLoading}>
                        {syncLoading ? <Loader2 className="h-4 w-4 animate-spin"/> : <RefreshCw className="h-4 w-4 mr-2"/>}
                        Sync Status
                    </Button>
                </div>

                {success === "true" && (
                    <Alert className="border-green-500 bg-green-50 dark:bg-green-950">
                        <Check className="h-4 w-4 text-green-600"/>
                        <AlertTitle>Success!</AlertTitle>
                        <AlertDescription>
                            Your subscription has been updated successfully. Changes may take a few moments to reflect.
                        </AlertDescription>
                    </Alert>
                )}

                {/* Current Usage */}
                {data.limits && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Zap className="h-5 w-5 text-primary" />
                                Current Usage
                            </CardTitle>
                            <CardDescription>Your current plan limits and usage</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-medium">Repositories</span>
                                        <Badge variant={data.limits.repositories.canAdd ? "default" : "destructive"}>
                                            {data.limits.repositories.current} / {data.limits.repositories.limit ?? "∞"}
                                        </Badge>
                                    </div>
                                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                                        <div
                                        className={`h-full transition-all duration-500 ${data.limits.repositories.canAdd ? "bg-primary" : "bg-destructive"}`} 
                                        style={{
                                            width: data.limits.repositories.limit ? `${Math.min((data.limits.repositories.current / data.limits.repositories.limit) * 100, 100)}%` : "0%",
                                        }}
                                        >
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-medium">
                                            Reviews per Repository                                
                                        </span>
                                        <Badge variant="outline">
                                            {isPro ? "Unlimited" : "5 per repo"}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {isPro ? "No limits on reviews" : "Free tier allows 5 reviews per repository"}
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Plans */}
                <div className="grid gap-6 md:grid-cols-2">
                    {/* Free Plan */}
                    <Card className={`relative overflow-hidden transition-all duration-300 ${!isPro ? "ring-2 ring-primary shadow-lg" : "hover:shadow-md"}`}>
                        <CardHeader>
                            <div className="flex items-start justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <Shield className="h-5 w-5" />
                                        Free
                                    </CardTitle>
                                    <CardDescription>Perfect for getting started</CardDescription>
                                </div>
                                {!isPro && <Badge className="ml-2">Current Plan</Badge>}
                            </div>
                            <div className="mt-2">
                                <span className="text-3xl font-bold">₹0</span>
                                <span className="text-muted-foreground">/month</span>
                            </div>
                        </CardHeader>

                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                {PLAN_FEATURES.free.map((feature) => (
                                    <div key={feature.name} className="flex items-center gap-2">
                                        {feature.included ? (
                                            <Check className="h-4 w-4 text-primary shrink-0"/>
                                        ) : (
                                            <X className="h-4 w-4 text-muted-foreground shrink-0"/>
                                        )}
                                        <span className={feature.included ? "" : "text-muted-foreground"}>
                                            {feature.name}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <Button className="w-full" variant="outline" disabled>
                                {!isPro ? "Current Plan" : "Downgrade"}
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Pro Plan */}
                     <Card className={`relative overflow-hidden transition-all duration-300 ${isPro ? "ring-2 ring-primary shadow-lg" : "hover:shadow-md"}`}>
                        {!isPro && (
                            <div className="absolute top-0 right-0">
                                <Badge className="rounded-none rounded-bl-lg px-3 py-1 bg-gradient-to-r from-indigo-500 to-purple-500 text-white border-0">
                                    <Sparkles className="h-3 w-3 mr-1" />
                                    Recommended
                                </Badge>
                            </div>
                        )}
                        <CardHeader>
                            <div className="flex items-start justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <CreditCard className="h-5 w-5" />
                                        Pro
                                    </CardTitle>
                                    <CardDescription>For Professional Developers</CardDescription>
                                </div>
                                {isPro && <Badge className="ml-2">Current Plan</Badge>}
                            </div>
                            <div className="mt-2">
                                <span className="text-3xl font-bold">₹499</span>
                                <span className="text-muted-foreground">/month</span>
                            </div>
                        </CardHeader>   

                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                {PLAN_FEATURES.pro.map((feature) => (
                                    <div key={feature.name} className="flex items-center gap-2">
                                        {feature.included ? (
                                            <Check className="h-4 w-4 text-primary shrink-0"/>
                                        ) : (
                                            <X className="h-4 w-4 text-muted-foreground shrink-0"/>
                                        )}
                                        <span className={feature.included ? "" : "text-muted-foreground"}>
                                            {feature.name}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            {isPro && isActive ? (
                                <Button className="w-full" variant="destructive"
                                onClick={handleCancelSubscription}
                                disabled={cancelLoading}
                                >
                                    {cancelLoading ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin mr-2"/>
                                            Cancelling...
                                        </>
                                    ) : (
                                        "Cancel Subscription"
                                    )}
                                </Button>
                            ) : (
                                <Button className="w-full bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white border-0"
                                onClick={handleUpgrade}
                                disabled={checkoutLoading}>
                                    {checkoutLoading ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin mr-2"/>
                                            Loading Checkout...     
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="h-4 w-4 mr-2" />
                                            Upgrade to Pro
                                        </>
                                    )}
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </>
    )
}