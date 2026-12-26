"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "./icons/Check";
import { Copy } from "./icons/Copy";
import { Plus } from "./icons/Plus";
import { UsersThree } from "./icons/UsersThree";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { errorText } from "@/lib/errorText";
import { focusIfFinePointer } from "@/lib/focus";
import { createClient } from "@/lib/supabase/client";
import { groupsInterface, type GroupDTO } from "@/modules/groups/groups.interface";
import { useT } from "./LocaleProvider";

interface GroupsListClientProps {
  initialGroups: GroupDTO[];
}

/** Groups list + Create/Join flows. */
export function GroupsListClient({ initialGroups }: GroupsListClientProps) {
  const t = useT();
  const router = useRouter();

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [createdGroup, setCreatedGroup] = useState<GroupDTO | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);

    try {
      const supabase = createClient();
      const group = await groupsInterface.createGroup(supabase, name);
      setCreatedGroup(group);
      setName("");
      setCreateOpen(false);
      router.refresh();
    } catch (err) {
      setCreateError(errorText(err, t, "error.createGroup"));
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    setJoinError(null);
    setJoining(true);

    try {
      const supabase = createClient();
      const group = await groupsInterface.joinGroup(supabase, code);
      router.push(`/groups/${group.id}`);
    } catch (err) {
      setJoinError(errorText(err, t, "error.joinGroup"));
      setJoining(false);
    }
  }

  async function handleCopyCreated() {
    if (!createdGroup) return;
    await navigator.clipboard.writeText(createdGroup.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() => {
            setCreateOpen((value) => !value);
            setJoinOpen(false);
          }}
        >
          <Plus aria-hidden="true" size={16} weight="bold" />
          {t("groups.create")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setJoinOpen((value) => !value);
            setCreateOpen(false);
          }}
        >
          {t("groups.join")}
        </Button>
      </div>

      {createdGroup && (
        <div className="panel flex max-w-xl items-center justify-between px-5 py-4">
          <div>
            <p className="font-body text-sm text-on-surface">
              {t("groups.createdShare", { name: createdGroup.name })}
            </p>
            <p translate="no" className="mt-1 font-mono text-lg tracking-[0.15em] text-on-surface">
              {createdGroup.invite_code}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCreated}
            aria-label={t("common.copyInviteCode")}
            className="icon-button"
          >
            {copied ? <Check aria-hidden="true" size={18} className="text-primary" /> : <Copy aria-hidden="true" size={18} />}
          </button>
        </div>
      )}

      {createOpen && (
        <form
          onSubmit={handleCreate}
          className="panel flex max-w-xl flex-col gap-3 p-5"
        >
          <label className="flex flex-col gap-1.5">
            <span className="font-body text-sm font-medium text-on-surface-variant">
              {t("common.groupName")}
            </span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("groups.namePlaceholder")}
              name="group_name"
              autoComplete="off"
              maxLength={100}
              className="field w-full"
              ref={focusIfFinePointer}
            />
          </label>
          {createError && <p role="alert" className="font-body text-sm text-error">{createError}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={creating}>
              {creating ? t("common.creating") : t("common.create")}
            </Button>
          </div>
        </form>
      )}

      {joinOpen && (
        <form
          onSubmit={handleJoin}
          className="panel flex max-w-xl flex-col gap-3 p-5"
        >
          <label className="flex flex-col gap-1.5">
            <span className="font-body text-sm font-medium text-on-surface-variant">
              {t("common.inviteCode")}
            </span>
            <input
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder={t("groups.codePlaceholder")}
              name="invite_code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="field w-full"
              ref={focusIfFinePointer}
            />
          </label>
          {joinError && <p role="alert" className="font-body text-sm text-error">{joinError}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={joining}>
              {joining ? t("common.joining") : t("common.join")}
            </Button>
          </div>
        </form>
      )}

      {initialGroups.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-12">
          <UsersThree aria-hidden="true" size={32} className="text-text-muted" />
          <h2 className="text-balance font-display text-3xl tracking-tight font-semibold text-on-surface">{t("groups.empty.title")}</h2>
          <p className="max-w-[50ch] font-body text-lg text-on-surface-variant">
            {t("groups.empty.body")}
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {initialGroups.map((group) => (
            <li key={group.id}>
              <Link href={`/groups/${group.id}`} className="group-tile">
                <span className="line-clamp-2 font-display text-xl leading-snug font-semibold text-on-surface">
                  {group.name}
                </span>
                <span className="mt-auto flex items-center justify-between gap-3">
                  <span className="flex items-center -space-x-2">
                    {group.preview_avatars.map((avatarUrl, index) => (
                      <Avatar key={index} src={avatarUrl} alt="" size={32} className="ring-2 ring-surface-container" />
                    ))}
                  </span>
                  <span className="font-body text-sm text-text-muted tabular-nums">
                    {t("nav.members", { n: group.member_count })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
