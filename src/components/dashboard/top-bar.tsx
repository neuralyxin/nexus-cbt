"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/account-provider";
import { Bi, T } from "@/components/ui/bi";
import { Chip } from "@/components/ui/chip";
import { useLang } from "@/lib/i18n/use-lang";
import type { Bilingual, Profile, Stream } from "@/lib/types";
import { LanguageToggle } from "./language-toggle";

interface TopBarProps {
  profile: Profile;
  onStreamChange: (stream: Stream) => void;
  onEditProfile: () => void;
  onReset: () => void;
}

function greetingKey(hour: number | null): string {
  if (hour === null) return "greeting.welcome";
  if (hour < 12) return "greeting.morning";
  if (hour < 17) return "greeting.afternoon";
  return "greeting.evening";
}

export function TopBar({ profile, onStreamChange, onEditProfile, onReset }: TopBarProps) {
  const { t, str } = useLang();
  // Hour is read after mount so server and client markup agree.
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => setHour(new Date().getHours()), []);

  const { account } = useAccount();
  const student: Bilingual = account
    ? { en: account.name || account.email.split("@")[0] || "", hi: account.name || account.email.split("@")[0] || "" }
    : t("auth.guestName");
  const greeting = t(greetingKey(hour), { name: student });

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-content flex-col gap-3 px-4 py-3 md:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">Nexus CBT</p>
            <h1 className="text-xl font-semibold text-primary">
              <Bi text={greeting} />
            </h1>
          </div>
          <div className="lg:hidden">
            <AvatarMenu onEditProfile={onEditProfile} onReset={onReset} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup.Root
            type="single"
            value={profile.stream}
            onValueChange={(v) => v && onStreamChange(v as Stream)}
            aria-label={str("top.stream")}
            className="inline-flex rounded-xl border border-border bg-surface-raised p-0.5"
          >
            {(["PCM", "PCB"] as const).map((s) => (
              <ToggleGroup.Item
                key={s}
                value={s}
                aria-label={str(`stream.${s}`)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-3 text-sm font-semibold text-secondary transition-colors duration-150 ease-out hover:text-primary data-[state=on]:bg-surface data-[state=on]:text-primary data-[state=on]:shadow-[inset_0_0_0_1px_var(--border-strong)]"
              >
                {s}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>

          <Chip className="min-h-8 text-sm text-primary">
            <T k="top.class" v={{ n: profile.classLevel }} inline />
          </Chip>
          <Chip className="min-h-8 text-sm text-primary">
            <span className="text-secondary">
              <T k="top.target" inline />:
            </span>
            {profile.targets.map((x) => str(`pattern.${x}`)).join(", ")}
          </Chip>

          <div className="ml-auto flex items-center gap-2 lg:ml-2">
            <LanguageToggle />
            <div className="hidden lg:block">
              <AvatarMenu onEditProfile={onEditProfile} onReset={onReset} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function AvatarMenu({ onEditProfile, onReset }: { onEditProfile: () => void; onReset: () => void }) {
  const { str } = useLang();
  const { account, signOut } = useAccount();
  const initial = (account?.name || account?.email || "").trim().charAt(0).toUpperCase();
  const item =
    "flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-sm text-primary outline-none data-[highlighted]:bg-surface-hover";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={str("top.account")}
        className="flex size-11 items-center justify-center rounded-full border border-border-strong bg-surface-raised text-sm font-semibold text-primary transition-colors duration-150 ease-out hover:bg-surface-hover"
      >
        {initial || <T k="auth.guestName" inline />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 min-w-48 rounded-xl border border-border-strong bg-surface-raised p-1.5 shadow-lg">
          <DropdownMenu.Item className={item} onSelect={onEditProfile}>
            <T k="top.editProfile" />
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={onReset}>
            <T k="top.reset" />
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {account ? (
            <>
              <DropdownMenu.Item asChild className={item}>
                <Link href="/account"><T k="auth.menu.account" /></Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item className={item} onSelect={() => void signOut()}>
                <T k="auth.menu.signout" />
              </DropdownMenu.Item>
            </>
          ) : (
            <DropdownMenu.Item asChild className={item}>
              <Link href="/signin?mode=signup"><T k="auth.menu.signin" /></Link>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
