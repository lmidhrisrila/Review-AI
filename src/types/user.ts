export type UserRole =
  | 'Owner / Admin'
  | 'Lead Researcher'
  | 'Reviewer'
  | 'Extractor'
  | 'Viewer';

export interface AppUser {
  id: string;
  username: string;
  name: string;
  email?: string;
  role: UserRole;
  avatarBg?: string;
  createdAt: string;
}

export interface AuthStatusResponse {
  needsAdminSetup: boolean;
  envPasscodeConfigured: boolean;
  hasUsers: boolean;
}
