import type { FirebaseConfig } from '@chirag127/oriz-auth';
import { AccountPanel, AuthProvider } from '@chirag127/oriz-auth/react';

interface AccountSettingsProps {
  firebaseConfig: FirebaseConfig;
  turnstileSiteKey?: string;
  emailLinkEndpoint?: string;
}

export default function AccountSettings({ firebaseConfig, turnstileSiteKey, emailLinkEndpoint }: AccountSettingsProps) {
  return (
    <AuthProvider firebaseConfig={firebaseConfig}>
      <AccountPanel
        {...(turnstileSiteKey && emailLinkEndpoint ? { turnstileSiteKey, emailLinkEndpoint } : {})}
        description="Sign-in is optional. It does not enable tracking, authorize Google Drive or automatically sync local data."
      />
    </AuthProvider>
  );
}
