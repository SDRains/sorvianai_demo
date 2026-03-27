'use client'

import { useState } from 'react'
import {
    Dialog,
    DialogBackdrop,
    DialogPanel,
    Menu,
    MenuButton,
    MenuItem,
    MenuItems,
    TransitionChild,
} from '@headlessui/react'
import {
    UsersIcon, NetworkIcon, HammerIcon, BarChartIcon,
    XIcon, CogIcon, MenuIcon, SearchIcon, BellIcon, BookIcon, ShieldIcon
} from "lucide-react";
import { useAppStore, type Page } from '@/store/useAppStore'

const navigation: { name: string; page: Page; icon: typeof BarChartIcon }[] = [
    { name: 'Dashboard', page: 'dashboard', icon: BarChartIcon },
    { name: 'Tools', page: 'tools', icon: HammerIcon },
    { name: 'Knowledge Base', page: 'knowledge-base', icon: BookIcon },
    { name: 'Connections', page: 'connections', icon: NetworkIcon },
    { name: 'Security', page: 'security', icon: ShieldIcon },
    { name: 'Team', page: 'team', icon: UsersIcon },
]

function classNames(...classes: string[]) {
    return classes.filter(Boolean).join(' ')
}

function getUserInitials(name: string): string {
    return name
        .split(' ')
        .map(part => part[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
}

export default function Navbar({ children }: { children?: React.ReactNode }) {
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const { activePage, setActivePage, user, logout } = useAppStore()

    const initials = user ? getUserInitials(user.name) : '??'

    return (
        <div>
            <Dialog open={sidebarOpen} onClose={setSidebarOpen} className="relative z-50 lg:hidden">
                <DialogBackdrop
                    transition
                    className="fixed inset-0 bg-gray-900/80 transition-opacity duration-300 ease-linear data-closed:opacity-0"
                />

                <div className="fixed inset-0 flex">
                    <DialogPanel
                        transition
                        className="relative mr-16 flex w-full max-w-xs flex-1 transform transition duration-300 ease-in-out data-closed:-translate-x-full"
                    >
                        <TransitionChild>
                            <div className="absolute top-0 left-full flex w-16 justify-center pt-5 duration-300 ease-in-out data-closed:opacity-0">
                                <button type="button" onClick={() => setSidebarOpen(false)} className="-m-2.5 p-2.5">
                                    <span className="sr-only">Close sidebar</span>
                                    <XIcon aria-hidden="true" className="size-6 text-white" />
                                </button>
                            </div>
                        </TransitionChild>

                        {/* Sidebar component, swap this element with another sidebar if you like */}
                        <div className="relative flex grow flex-col gap-y-5 overflow-y-auto bg-gray-900 px-6 pb-4 ring-1 ring-white/10">
                            <div className="relative flex h-16 shrink-0 items-center">
                                <img
                                    alt="Your Company"
                                    src="https://tailwindcss.com/plus-assets/img/logos/mark.svg?color=indigo&shade=500"
                                    className="h-8 w-auto"
                                />
                            </div>
                            <nav className="relative flex flex-1 flex-col">
                                <ul role="list" className="flex flex-1 flex-col gap-y-7">
                                    <li>
                                        <ul role="list" className="-mx-2 space-y-1">
                                            {navigation.map((item) => (
                                                <li key={item.name}>
                                                    <button
                                                        onClick={() => { setActivePage(item.page); setSidebarOpen(false) }}
                                                        className={classNames(
                                                            activePage === item.page
                                                                ? 'bg-white/5 text-white'
                                                                : 'text-gray-400 hover:bg-white/5 hover:text-white',
                                                            'group flex w-full gap-x-3 rounded-md p-2 text-sm/6 font-semibold cursor-pointer',
                                                        )}
                                                    >
                                                        <item.icon aria-hidden="true" className="size-6 shrink-0" />
                                                        {item.name}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </li>

                                    <li className="mt-auto">
                                        <button
                                            onClick={() => { setActivePage('settings'); setSidebarOpen(false) }}
                                            className="group -mx-2 flex w-full gap-x-3 rounded-md p-2 text-sm/6 font-semibold text-gray-400 hover:bg-white/5 hover:text-white cursor-pointer"
                                        >
                                            <CogIcon aria-hidden="true" className="size-6 shrink-0" />
                                            Settings
                                        </button>
                                    </li>
                                </ul>
                            </nav>
                        </div>
                    </DialogPanel>
                </div>
            </Dialog>

            {/* Static sidebar for desktop */}
            <div className="hidden bg-white border-r border-gray-200 lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-64 lg:flex-col">
                <div className="flex grow flex-col gap-y-5 overflow-y-auto pb-4">
                    <div className="pt-6 pb-2.5 border-b border-gray-200 shadow-xs">
                        <span className='px-8' style={{ fontSize: 18, fontWeight: 700, color: '#111827', letterSpacing: "-0.3px" }}>Sorvian AI</span>
                    </div>
                    <nav className="flex flex-1 flex-col">
                        <ul role="list" className="flex flex-1 flex-col gap-y-7">
                            <li>
                                <ul role="list" className="space-y-0">
                                    {navigation.map((item) => (
                                        <li key={item.name}>
                                            <button
                                                onClick={() => setActivePage(item.page)}
                                                className={classNames(
                                                    activePage === item.page ? "bg-blue-50 text-primary-blue font-semibold border-r-4 border-primary-blue"
                                                        : "bg-transparent text-gray-600 font-normal border-r-4 border-transparent hover:bg-gray-50",
                                                    'group flex w-full gap-x-3 py-3 px-6 text-sm font-sans items-center cursor-pointer',
                                                )}
                                            >
                                                <item.icon aria-hidden="true" className="size-5 shrink-0" />
                                                {item.name}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                            <li className="mt-auto">
                                <button
                                    onClick={() => setActivePage('settings')}
                                    className={classNames(
                                        activePage === 'settings' ? "bg-blue-50 text-primary-blue font-semibold border-r-4 border-primary-blue"
                                            : "bg-transparent text-gray-600 font-normal border-r-4 border-transparent hover:bg-gray-50",
                                        'group flex w-full gap-x-3 py-3 px-6 text-sm font-sans items-center cursor-pointer',
                                    )}
                                >
                                    <CogIcon aria-hidden="true" className="size-5 shrink-0" />
                                    Settings
                                </button>
                            </li>
                        </ul>
                    </nav>
                </div>
            </div>

            <div className="lg:pl-64">
                <div className="sticky top-0 z-40 flex py-2.5 shrink-0 items-center gap-x-4 border-b border-gray-200 bg-white px-4 shadow-xs sm:gap-x-6 sm:px-6 lg:px-8">
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="-m-2.5 p-2.5 text-gray-700 hover:text-gray-900 lg:hidden"
                    >
                        <span className="sr-only">Open sidebar</span>
                        <MenuIcon aria-hidden="true" className="size-6" />
                    </button>

                    {/* Separator */}
                    <div aria-hidden="true" className="h-6 w-px bg-gray-900/10 lg:hidden" />

                    <div className="flex flex-1 gap-x-4 self-stretch lg:gap-x-6">
                        <form action="#" method="GET" className="grid flex-1 grid-cols-1 items-center">
                            <div className='flex items-center w-fit bg-neutral-50 h-fit px-2 rounded-xl border border-neutral-200 space-x-1'>
                                <SearchIcon
                                    aria-hidden="true"
                                    className="pointer-events-none col-start-1 row-start-1 size-4 self-center text-gray-400"
                                />
                                <input
                                    name="search"
                                    placeholder="Search tickets, docs, connections..."
                                    aria-label="Search tickets, docs, connections..."
                                    className="text-sm min-w-72 py-2 px-1.5"
                                />
                            </div>
                        </form>
                        <div className="flex items-center gap-x-4">
                            <button type="button" className="-m-2.5 p-2.5 text-gray-800 hover:text-gray-500 cursor-pointer">
                                <BellIcon aria-hidden="true" className="size-5" />
                            </button>

                            {/* Profile dropdown */}
                            <Menu as="div" className="relative">
                                <MenuButton className="relative flex items-center">
                                    {user?.picture ? (
                                        <img
                                            src={user.picture}
                                            alt={user.name}
                                            className="size-9 rounded-full cursor-pointer"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className='p-2 text-white rounded-full bg-primary-blue px-2.5 cursor-pointer text-sm font-semibold'>
                                            {initials}
                                        </div>
                                    )}
                                </MenuButton>
                                <MenuItems
                                    transition
                                    className="absolute right-0 z-10 mt-2.5 w-48 origin-top-right rounded-md bg-white py-2 shadow-lg outline outline-gray-900/5 transition data-closed:scale-95 data-closed:transform data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:duration-75 data-leave:ease-in"
                                >
                                    {user && (
                                        <div className="px-3 py-2 border-b border-gray-100 mb-1">
                                            <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
                                            <p className="text-xs text-gray-500 truncate">{user.email}</p>
                                        </div>
                                    )}
                                    <MenuItem>
                                        <a
                                            href="#"
                                            className="block px-3 py-1 text-sm/6 text-gray-900 data-focus:bg-gray-50 data-focus:outline-hidden"
                                        >
                                            Your profile
                                        </a>
                                    </MenuItem>
                                    <MenuItem>
                                        <button
                                            onClick={() => logout()}
                                            className="block w-full text-left px-3 py-1 text-sm/6 text-gray-900 data-focus:bg-gray-50 data-focus:outline-hidden cursor-pointer"
                                        >
                                            Sign out
                                        </button>
                                    </MenuItem>
                                </MenuItems>
                            </Menu>
                        </div>
                    </div>
                </div>

                <main className="py-10 bg-neutral-50 min-h-screen">
                    <div className="px-4 sm:px-6 lg:px-8">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    )
}
