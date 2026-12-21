'use client';
import { Banner, Card, Section } from '@/components/ui';
export default function Account() {
  return (
    <Card><div className="p-4 lg:pl-[22px] lg:pr-[56px] grid gap-4 max-w-[860px]">
      <Section title="Account" />
      <Banner kind="info">This build runs as a single local user. There are no accounts, sign-in or cloud sync; saved research stays in this browser.</Banner>
      <p className="text-body">Multi-user accounts and team sharing are planned for a later phase.</p>
    </div></Card>
  );
}
