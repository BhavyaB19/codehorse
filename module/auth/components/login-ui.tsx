"use client"

import { Button } from "@/components/ui/button"
import { signIn } from "@/lib/auth-client"
import { ArrowRight, CheckCircle2, GithubIcon, Loader2, Sparkles } from "lucide-react"
import { useState } from "react"

const LoginUI = () => {
    const [isLoading, setIsLoading] = useState(false)

    const handleGithubLogin = async () => {
        setIsLoading(true)
        try {
            await signIn.social({ provider: "github" })
        } catch (error) {
            console.error("Error during GitHub sign-in:", error)
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.08),transparent_35%),radial-gradient(circle_at_80%_0%,rgba(236,72,153,0.08),transparent_30%),linear-gradient(135deg,#0a0a0a,#0f1115,#0b0d12)] px-4 py-12 text-white">
            <div className="absolute inset-0 opacity-30 blur-3xl" aria-hidden>
                <div className="absolute left-10 top-20 h-48 w-48 rounded-full bg-purple-500/30" />
                <div className="absolute right-24 top-10 h-56 w-56 rounded-full bg-blue-500/25" />
                <div className="absolute bottom-10 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-emerald-500/20" />
            </div>

            <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 gap-8 rounded-2xl border border-white/5 bg-white/5 p-8 backdrop-blur-xl md:grid-cols-[1.1fr_0.9fr] md:p-10 shadow-2xl shadow-black/40">
                {/* Left Part */}
                <div className="flex flex-col gap-6">
                    <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-zinc-200">
                        <Sparkles size={14} />
                        Code review assistant
                    </div>

                    <div className="space-y-4">
                        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
                            Welcome back to CodeHorse
                        </h1>
                        <p className="max-w-xl text-sm text-zinc-200 sm:text-base">
                            Ship with confidence using AI-powered reviews. Sign in to keep your repos in sync, review pull requests faster, and stay on top of quality.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {[
                            "Review automation that understands context",
                            "Actionable suggestions, not noise",
                            "Secure by design with GitHub OAuth",
                            "Realtime insights on every PR",
                        ].map((item) => (
                            <div
                                key={item}
                                className="flex items-start gap-2 rounded-lg border border-white/5 bg-black/30 p-3 text-sm text-zinc-100"
                            >
                                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
                                <span>{item}</span>
                            </div>
                        ))}
                    </div>

                    <div className="flex items-center gap-3 text-sm text-zinc-200">
                        <div className="h-10 w-10 rounded-xl border border-white/10 bg-white/5" />
                        <div>
                            <p className="font-medium text-white">CodeHorse Cloud</p>
                            <p className="text-xs text-zinc-300">
                                Trusted by teams building with AI-powered reviews.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Part */}
                <div className="flex flex-col justify-center gap-6 rounded-xl border border-white/5 bg-black/40 p-6 shadow-xl">
                    <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.2em] text-zinc-400">Sign in</p>
                        <h2 className="text-2xl font-semibold text-white">Continue with GitHub</h2>
                        <p className="text-sm text-zinc-300">
                            We use GitHub OAuth. No passwords to manage.
                        </p>
                    </div>

                    <Button
                        size="lg"
                        className="group w-full justify-center gap-3 bg-white text-black transition hover:-translate-y-0.5 hover:bg-white"
                        onClick={handleGithubLogin}
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <GithubIcon className="h-4 w-4" />
                        )}
                        Continue with GitHub
                        <ArrowRight className="h-4 w-4 transition duration-200 group-hover:translate-x-1" />
                    </Button>

                    <div className="space-y-3 rounded-lg border border-white/5 bg-white/5 p-4 text-sm text-zinc-200">
                        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
                            <div className="h-px flex-1 bg-white/10" />
                            Why GitHub?
                            <div className="h-px flex-1 bg-white/10" />
                        </div>
                        <ul className="space-y-2">
                            <li className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
                                Secure OAuth flow keeps your credentials safe.
                            </li>
                            <li className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
                                Sync repos to get contextual reviews instantly.
                            </li>
                            <li className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
                                Sign out anytime from your GitHub account settings.
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default LoginUI
