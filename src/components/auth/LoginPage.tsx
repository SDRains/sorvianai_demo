'use client';

import {useState} from "react";
import {Layers3, ShieldIcon, PlugIcon, BookOpenCheckIcon} from "lucide-react";
import Button from "@/components/globals/Button";
import Image from "next/image";

export default function LoginPageComponent() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    return (
        <div className="min-h-screen flex">
            {/* Left — Login Form */}
            <div className="flex-1 flex flex-col justify-center items-center p-12 bg-white mb-8">
                <div className="mb-8 text-center">
                    <div className="flex items-center justify-center gap-2.5 mb-1">
                        <Layers3 className='size-6 text-primary-blue' />
                        <span className="text-2xl font-bold text-gray-900 tracking-tight">Sorvian</span>
                    </div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider font-medium">AI Middleware Platform</p>
                </div>

                <div className="w-full max-w-md bg-white rounded-2xl p-10 shadow-lg border border-gray-200 animate-fade-in">
                    <h2 className="text-xl font-bold text-gray-900 mb-1">Welcome back</h2>
                    <p className="text-sm text-gray-500 mb-7">Sign in to your organization workspace</p>

                    {/* SSO Buttons */}
                    <div className="flex flex-col gap-2.5 mb-6">
                        <a href="/api/auth/google">
                            <Button variant="sso" className="w-full">
                                <Image src="/sso/google_icon.png" alt="Google" width={20} height={20} /> Continue with Google
                            </Button>
                        </a>
                        <a href="/api/auth/microsoft">
                            <Button variant="sso" className="w-full">
                                <Image src="/sso/ms_icon.png" alt="Microsoft" width={20} height={20} /> Continue with Microsoft
                            </Button>
                        </a>
                    </div>

                    {/* Divider */}
                    <div className="flex items-center gap-3 mb-6">
                        <div className="flex-1 h-px bg-gray-200" />
                        <span className="text-xs text-gray-400 font-medium">OR</span>
                        <div className="flex-1 h-px bg-gray-200" />
                    </div>

                    {/* Email / Password */}
                    <div className="mb-4">
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Work email</label>
                        <input
                            type="email"
                            placeholder="you@company.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-800 bg-gray-50 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>
                    <div className="mb-6">
                        <div className="flex justify-between items-center mb-1.5">
                            <label className="text-xs font-medium text-gray-700">Password</label>
                            <a href="#" className="text-xs text-primary-blue font-medium hover:underline">Forgot password?</a>
                        </div>
                        <input
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-800 bg-gray-50 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>

                    <Button variant="primary" className="w-full py-3 text-base">
                        Sign In
                    </Button>

                    <p className="text-center text-xs text-gray-400 mt-5">
                        Don&apos;t have an account? <a href="#" className="text-primary-blue font-semibold hover:underline">Request access</a>
                    </p>
                </div>

                <p className="text-xs text-gray-400 mt-6 text-center">
                    Protected by enterprise-grade encryption · SOC 2 · HIPAA compliant
                </p>
            </div>

            {/* Right — Hero Panel */}
            <div className="flex-1 flex flex-col justify-center p-16 bg-primary-blue text-white relative overflow-hidden pt-8">
                {/* Decorative circles */}
                <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full border border-white/10" />
                <div className="absolute -bottom-32 -left-16 w-96 h-96 rounded-full border border-white/5" />

                <div className="relative z-10">
                    <div className="inline-block px-3.5 py-1.5 rounded-full bg-white/15 text-xs font-semibold mb-7 tracking-wider">
                        TRUSTED BY ENTERPRISE
                    </div>
                    <h1 className="text-4xl font-bold leading-tight mb-5 tracking-tight">
                        AI that respects<br />your data boundaries
                    </h1>
                    <p className="text-base leading-relaxed opacity-80 max-w-md mb-10">
                        Sorvian sits between your business systems and AI — scanning for sensitive data, routing intelligently, and keeping your IP protected.
                    </p>

                    {/* Feature pills */}
                    <div className="flex flex-col gap-3.5">
                        {[
                            { icon: <ShieldIcon size={18} />, text: "PII detection with 500+ built-in rules" },
                            { icon: <PlugIcon size={18} />, text: "25+ enterprise connectors out of the box" },
                            { icon: <BookOpenCheckIcon size={18} />, text: "Knowledge base RAG in under 5 seconds" },
                        ].map((item, i) => (
                            <div key={i} className="flex items-center gap-3 animate-slide-in" style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
                                <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
                                    {item.icon}
                                </div>
                                <span className="text-sm font-medium">{item.text}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
