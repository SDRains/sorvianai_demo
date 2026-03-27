'use client';

import React from "react";

interface Props {
    children: React.ReactNode;
    variant?: 'primary' | 'secondary' | 'ghost' | 'sso';
    onClick?: () => void;
    className?: string;
    disabled?: boolean;
}

export default function Button({ children, variant = "primary", onClick, className = "", disabled = false }: Props) {
    const base = "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer transition-all duration-150";
    const variants = {
        primary: "bg-primary-blue text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed",
        secondary: "bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200",
        ghost: "bg-transparent text-gray-600 hover:bg-gray-100",
        sso: "bg-white text-gray-700 border border-gray-200 w-full justify-center hover:bg-gray-50",
    };
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`${base} ${variants[variant]} ${className}`}
        >
            {children}
        </button>
    );
}