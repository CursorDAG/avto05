export interface UpdateMeInput {
  name?: string;
  region?: string;
  city?: string;
  // avatarUrl осознанно опущен: устанавливается только через avatar.confirm.
}

export interface AvatarUploadUrlInput {
  contentType: string;
  contentLength: number;
}
