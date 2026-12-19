"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, type ComponentType, type ReactNode } from "react"
import { UserButton } from "@clerk/nextjs"
import { ThemeSwitcher } from "@/components/ui/theme-switcher"
import {
  FolderClosed,
  Menu,
  MessageSquareText,
  Trash2,
} from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useClerkAppearance } from "@/components/clerk-appearance"
import { cn } from "@/lib/utils"

type NavItem = {
  href: string
  label: string
  icon: ComponentType<{ className?: string }>
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Files", icon: FolderClosed },
  { href: "/trash", label: "Trash", icon: Trash2 },
  { href: "/ask", label: "Ask", icon: MessageSquareText },
]

function Logo({ withName = true }: { withName?: boolean }) {
  return (
    <Link href="/dashboard" aria-label="Droply files" className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/droply.ico" alt="" className="size-6 shrink-0" />
      {withName && <span className="font-onest text-xl font-semibold tracking-[-0.02em]">Droply</span>}
    </Link>
  )
}

function NavLinks({ rail = false, onNavigate }: { rail?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <nav className={cn("flex flex-col gap-0.5", rail && "items-center")}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-label={rail ? label : undefined}
            title={rail ? label : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center rounded-md text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
              rail ? "size-9 justify-center" : "h-10 gap-2.5 px-2.5",
              active
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
            )}
          >
            <Icon className={cn("size-4 shrink-0", active && "text-foreground")} />
            {!rail && label}
          </Link>
        )
      })}
    </nav>
  )
}

function ThemeSwitch({ rail = false }: { rail?: boolean }) {
  return <ThemeSwitcher className={rail ? undefined : "shrink-0"} />
}

function Account({ rail = false }: { rail?: boolean }) {
  const appearance = useClerkAppearance()
  return (
    <UserButton
      showName={!rail}
      appearance={{
        ...appearance,
        elements: {
          ...appearance.elements,
          rootBox: rail ? "" : "w-full",
          userButtonTrigger:
            "w-full rounded-md px-1.5 py-1 hover:bg-sidebar-accent/60 focus:shadow-none focus-visible:ring-2 focus-visible:ring-ring/30",
          userButtonBox: { flexDirection: "row-reverse", justifyContent: "flex-end", gap: "0.625rem", width: "100%" },
          userButtonOuterIdentifier: { fontSize: "0.875rem", fontWeight: 500, paddingLeft: 0, overflow: "hidden", textOverflow: "ellipsis" },
          avatarBox: "size-7",
        },
      }}
    />
  )
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between px-4">
        <Logo />
        <ThemeSwitch />
      </div>
      <div className="px-2.5 pt-1">
        <p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">Workspace</p>
        <NavLinks onNavigate={onNavigate} />
      </div>
      <div className="mt-auto border-t border-sidebar-border p-3">
        <Account />
      </div>
    </div>
  )
}

/**
 * Signed-in layout: a sidebar on desktop (or an icon rail with `rail`), a top bar with a
 * slide-out menu on mobile. With `rail`, the page supplies its own mobile navigation.
 */
export function AppShell({ children, rail = false }: { children: ReactNode; rail?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="flex min-h-dvh has-[[data-file-browser]]:h-dvh has-[[data-file-browser]]:overflow-hidden bg-background/80 text-foreground">
      {rail ? (
        <aside className="sticky top-0 hidden h-[100dvh] w-[60px] shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar/90 backdrop-blur-md py-3 lg:flex">
          <Logo withName={false} />
          <div className="mt-5">
            <NavLinks rail />
          </div>
          <div className="mt-auto flex flex-col items-center gap-2">
            <ThemeSwitch rail />
            <Account rail />
          </div>
        </aside>
      ) : (
        <aside className="sticky top-0 hidden h-[100dvh] w-[232px] shrink-0 border-r border-sidebar-border bg-sidebar/90 backdrop-blur-md lg:block">
          <SidebarBody />
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!rail && (
          <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-3 lg:hidden">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Menu className="size-[18px]" />
              </button>
              <Logo />
            </div>
            <Account rail />
          </header>
        )}
        {children}
      </div>

      {!rail && (
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-[264px] p-0 sm:max-w-[264px]">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <SidebarBody onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

export { NavLinks, ThemeSwitch }
