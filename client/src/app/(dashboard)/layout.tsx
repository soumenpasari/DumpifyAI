"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Save, Image as ImageIcon, Settings, LogOut, BrainCircuit, Folder } from "lucide-react"
import { signOut, useSession } from "next-auth/react"

import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const pathname = usePathname()
    const { data: session } = useSession()

    const navItems = [
        { name: "Home", href: "/", icon: Home },
        { name: "Backup", href: "/backup", icon: Save },
        { name: "Gallery", href: "/gallery", icon: ImageIcon },
        { name: "Albums", href: "/albums", icon: Folder }, // Added Albums
        { name: "AI Features", href: "/ai-features", icon: BrainCircuit },
        { name: "Settings", href: "/settings", icon: Settings },
    ]

    return (
        <div className="grid min-h-screen w-full md:grid-cols-[220px_1fr] lg:grid-cols-[280px_1fr]">
            <div className="hidden border-r bg-muted/40 md:block sticky top-0 h-screen overflow-y-auto">
                <div className="flex h-full max-h-screen flex-col gap-2">
                    <div className="flex h-14 items-center border-b px-4 lg:h-[60px] lg:px-6">
                        <Link href="/" className="flex items-center gap-2 font-semibold">
                            <img src="/logo/SVG/block-icon-black.svg" alt="Dumpify Logo" className="h-8 w-8 block dark:hidden" />
                            <img src="/logo/SVG/block-icon-white.svg" alt="Dumpify Logo" className="h-8 w-8 hidden dark:block" />
                            <span className="text-xl font-bold text-primary">Dumpify</span>
                        </Link>
                    </div>
                    <div className="flex-1">
                        <nav className="grid items-start px-2 text-sm font-medium lg:px-4">
                            {navItems.map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all hover:text-primary ${(item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href))
                                        ? "bg-muted text-primary"
                                        : "text-muted-foreground"
                                        }`}
                                >
                                    <item.icon className="h-4 w-4" />
                                    {item.name}
                                </Link>
                            ))}
                        </nav>
                    </div>
                    {/* User Profile & Logout */}
                    <div className="mt-auto p-4 border-t">
                        {session?.user && (
                            <div className="flex items-center justify-between gap-2 px-2 bg-card/50 p-2 rounded-lg border">
                                <div className="flex items-center gap-3 overflow-hidden">
                                    <Avatar className="h-9 w-9 border">
                                        <AvatarImage src={session.user.image || ""} alt={session.user.name || "User"} />
                                        <AvatarFallback>{session.user.name?.charAt(0).toUpperCase() || "U"}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex flex-col overflow-hidden">
                                        <span className="text-sm font-medium truncate">{session.user.name}</span>
                                        <span className="text-xs text-muted-foreground truncate">{session.user.email}</span>
                                    </div>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-background shrink-0"
                                    onClick={() => signOut({ callbackUrl: "/login" })}
                                    title="Logout"
                                >
                                    <LogOut className="h-4 w-4" />
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <div className="flex flex-col">
                <main className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
                    {children}
                </main>
            </div>
        </div>
    )
}
