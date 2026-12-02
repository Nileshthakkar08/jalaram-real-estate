'use client';

import { PageHeader } from '@/components/shared/page-header';
import { ProfileSettings } from '@/components/account/profile-forms';
import { BUSINESS } from '@/lib/business';

export default function OwnerProfilePage() {
  return (
    <>
      <PageHeader title="Profile" description={`Your contact details are used by the ${BUSINESS.name} team to coordinate with you.`} />
      <ProfileSettings />
    </>
  );
}
