import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
import {
  readJsonStorage,
  readStorageEntries,
  readStorageItem,
  removeStorageItem,
  writeJsonStorage,
  writeStorageItem,
} from './safeStorage';
import useModalAccessibility from './useModalAccessibility';
import GoogleSignInButton from './GoogleSignInButton';
import googleLogo from './google-logo.png';
import './login.css';
import { STATE_ENCODING } from './stateCodec.js';

export type AuthUser = {
  id: string;
  username: string;
  email: string | null;
  role: 'user' | 'admin';
  mustChangePassword: boolean;
  canAccessModeling: boolean;
  friendCode?: string | null;
  saveFriendCode?: boolean;
  googleLinked?: boolean;
  hasPassword?: boolean;
  googleCreated?: boolean;
  canChangeUsername?: boolean;
  googleSessionVerified?: boolean;
  canLinkGoogle?: boolean;
  hasGoogleBackup?: boolean;
};

export type AuthResult = {
  message: string;
  status?: 'active' | 'pending';
  user?: AuthUser;

};

type GoogleAction = 'login' | 'link' | 'set-password';
type GoogleAuthInput = {
  action: GoogleAction;
  credential: string;
  termsAccepted?: boolean;
  currentPassword?: string;
  newPassword?: string;
};

export type RegisterInput = {
  username: string;
  email?: string;
  password: string;
  inviteCode?: string;
};

export type ProfileInput = {
  email?: string;
  inviteCode?: string;
  currentPassword?: string;
};

export type AutoSavePreferenceControl = {
  enabled: boolean;
  disabled?: boolean;
  onChange: (enabled: boolean) => void | Promise<void>;
};

type AuthClient = ReturnType<typeof createAuthClient>;
type StorageClient = ReturnType<typeof createStorageClient>;

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  recoverPassword: (identifier: string) => Promise<AuthResult>;
  changePassword: (newPassword: string) => Promise<AuthResult>;
  updateProfile: (input: ProfileInput) => Promise<AuthResult>;
  updateFriendCode: (friendCode: string | null, saveFriendCode: boolean) => Promise<AuthResult>;
  deleteAccount: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  googleClientId: string;
  prepareGoogle: (action: GoogleAction) => Promise<{ nonce: string }>;
  authenticateGoogle: (input: GoogleAuthInput) => Promise<AuthResult>;
  unlinkGoogle: (currentPassword: string) => Promise<AuthResult>;
  googleAccountAction: (action: 'verify-password' | 'username' | 'password' | 'link-existing', input: Record<string, unknown>) => Promise<AuthResult>;
  downloadGoogleBackup: () => Promise<void>;
};

type LoginLocale = 'ko' | 'ja' | 'en';

type LoginText = {
  localeBadge: string;
  accountNoun: string;
  close: string;
  authTabsLabel: string;
  loginTitle: string;
  registerTitle: string;
  recoverTitle: string;
  changeTitle: string;
  loginDescription: string;
  registerDescription: string;
  recoverDescription: string;
  changeDescription: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  emailLabel: string;
  emailOptionalHint: string;
  loginIdentifierLabel: string;
  recoverIdentifierLabel: string;
  loginIdentifierPlaceholder: string;
  recoverIdentifierPlaceholder: string;
  passwordLabel: string;
  newPasswordLabel: string;
  passwordPlaceholder: string;
  newPasswordPlaceholder: string;
  passwordConfirmLabel: string;
  newPasswordConfirmLabel: string;
  passwordConfirmPlaceholder: string;
  inviteCodeLabel: string;
  optionalShort: string;
  inviteCodePlaceholder: string;
  loading: string;
  editProfile: string;
  logout: string;
  accountCopy: string;
  authButton: string;
  forgotPassword: string;
  backToLogin: string;
  loginAction: string;
  registerAction: string;
  recoverAction: string;
  changePasswordAction: string;
  processing: string;
  saveAction: string;
  saving: string;
  profileTitle: string;
  profileDescriptionWithInvite: string;
  profileDescriptionEmailOnly: string;
  autoSaveLabel: string;
  autoSaveHint: string;
  inviteCodeRegistered: string;
  conflictMessage: string;
  conflictLocal: string;
  conflictRemote: string;
  conflictMerge: string;
  conflictUseRemote: string;
  conflictUploadLocal: string;
  conflictOverwriteWarningRemote: string;
  conflictOverwriteWarningLocal: string;
  passwordMismatchError: string;
  tempPasswordNotice: string;
  genericRequestError: string;
  profileSaveError: string;
  invalidStorageTokenError: string;
  storageApiMissingError: string;
  storageSyncError: string;
  deleteAccountAction: string;
  deleteAccountTitle: string;
  deleteAccountDescription: string;
  deleteAccountGoogleDescription: string;
  deleteAccountConfirm: string;
  termsAgreement: string;
  termsLink: string;
  googleTitle: string;
  googleRegisterDescription: string;
  googleConsent: string;
  googleLinkButton: string;
  googleVerifyPassword: string;
  googleVerifiedSession: string;
  googleSetup: string;
  googleSetupHint: string;
  googleUsernameHint: string;
  googleRename: string;
  googleExisting: string;
  googleExistingHint: string;
  googleExistingConfirm: string;
  googleBackup: string;
  googleLinkDescription: string;
  googleLinked: string;
  googleUnlink: string;
  googleSetPassword: string;
  googlePasswordHint: string;
  googleRetry: string;
  googleLoadError: string;
};

type LoginUiOptions = {
  showInviteCode: boolean;
  locale: LoginLocale;
  text: LoginText;
};

const LOGIN_TEXT: Record<LoginLocale, LoginText> = {
  ko: {
    localeBadge: 'KO',
    accountNoun: '계정',
    close: '닫기',
    authTabsLabel: '인증 방식',
    loginTitle: '로그인',
    registerTitle: '회원가입',
    recoverTitle: '비밀번호 찾기',
    changeTitle: '새 비밀번호 설정',
    loginDescription: '아이디 또는 등록한 이메일로 로그인할 수 있습니다.',
    registerDescription: '아이디와 비밀번호만 필수이며 이메일은 선택입니다.',
    recoverDescription: '이메일을 등록한 계정에 30분 동안 유효한 임시 비밀번호를 보냅니다.',
    changeDescription: '계속하려면 사용할 새 비밀번호를 설정해 주세요.',
    usernameLabel: '아이디',
    usernamePlaceholder: '영문, 숫자, _',
    emailLabel: '이메일',
    emailOptionalHint: '선택 · 로그인/비밀번호 찾기용',
    loginIdentifierLabel: '아이디 또는 이메일',
    recoverIdentifierLabel: '아이디 또는 등록 이메일',
    loginIdentifierPlaceholder: '아이디 또는 이메일',
    recoverIdentifierPlaceholder: '계정 찾기',
    passwordLabel: '비밀번호',
    newPasswordLabel: '새 비밀번호',
    passwordPlaceholder: '비밀번호',
    newPasswordPlaceholder: '10자 이상',
    passwordConfirmLabel: '비밀번호 확인',
    newPasswordConfirmLabel: '새 비밀번호 확인',
    passwordConfirmPlaceholder: '비밀번호 다시 입력',
    inviteCodeLabel: '초대코드',
    optionalShort: '선택',
    inviteCodePlaceholder: '초대코드 입력',
    loading: '로그인 상태 확인 중…',
    editProfile: '정보 수정',
    logout: '로그아웃',
    accountCopy: '로그인하면 이 사이트의 저장 데이터를 계정과 동기화할 수 있어요.',
    authButton: '로그인 · 회원가입',
    forgotPassword: '비밀번호를 잊으셨나요?',
    backToLogin: '로그인으로 돌아가기',
    loginAction: '로그인',
    registerAction: '가입하기',
    recoverAction: '임시 비밀번호 받기',
    changePasswordAction: '비밀번호 변경',
    processing: '처리 중…',
    saveAction: '저장',
    saving: '저장 중…',
    profileTitle: '정보 수정',
    profileDescriptionWithInvite: '이메일과 초대코드를 등록하거나 변경할 수 있습니다.',
    profileDescriptionEmailOnly: '이메일을 등록하거나 변경할 수 있습니다.',
    autoSaveLabel: '자동저장',
    autoSaveHint: '',
    inviteCodeRegistered: '초대코드 등록 완료',
    conflictMessage: '로그인 계정 데이터와 이 브라우저의 로컬 데이터가 다릅니다. 사용할 데이터를 선택해 주세요.',
    conflictLocal: '로컬',
    conflictRemote: '클라우드',
    conflictMerge: '가져오기 (데이터 합치기)',
    conflictUseRemote: '클라우드 데이터 사용',
    conflictUploadLocal: '로컬 데이터 사용',
    conflictOverwriteWarningRemote: '정말로 기존 로컬 데이터를 클라우드 데이터로 덮어씌우시겠습니까?\n기존 로컬 데이터는 모두 삭제되며 되돌릴 수 없습니다.',
    conflictOverwriteWarningLocal: '정말로 기존 클라우드 데이터를 로컬 데이터로 덮어씌우시겠습니까?\n기존 클라우드 데이터는 모두 삭제되며 되돌릴 수 없습니다.',
    termsAgreement: '에 동의합니다.',
    termsLink: '이용약관 및 개인정보처리방침',
    googleTitle: '구글 계정',
    googleRegisterDescription: 'Google로 처음 로그인하면 임시 아이디로 자동 가입됩니다.',
    googleLinkDescription: 'Google 계정을 연결하려면 먼저 현재 비밀번호를 확인해 주세요.',
    googleLinked: '연결된 구글 계정',
    googleUnlink: '구글 연결 해제',
    googleSetPassword: '비밀번호 설정',
    googlePasswordHint: '비밀번호를 설정하면 아이디로도 로그인할 수 있습니다. 기존 계정 연동은 비밀번호를 설정하기 전에 해 주세요.',
    googleRetry: '구글 인증 다시 시작',
    googleLoadError: '구글 로그인 창을 불러오지 못했습니다. 다시 시도해 주세요.',
    passwordMismatchError: '비밀번호 확인이 일치하지 않습니다.',
    tempPasswordNotice: '임시 비밀번호로 로그인했습니다. 새 비밀번호를 설정해 주세요.',
    genericRequestError: '요청을 처리하지 못했습니다.',
    profileSaveError: '정보를 저장하지 못했습니다.',
    invalidStorageTokenError: '저장 서버 인증 응답이 올바르지 않습니다.',
    storageApiMissingError: '계정 저장 API 주소가 설정되지 않았습니다.',
    storageSyncError: '사용자 데이터를 동기화하지 못했습니다.',
    deleteAccountAction: '회원 탈퇴',
    deleteAccountTitle: '계정 삭제',
    deleteAccountDescription: '계정을 삭제하려면 비밀번호를 입력해 주세요. 이 작업은 되돌릴 수 없습니다.',
    deleteAccountGoogleDescription: 'Google로 로그인한 이 계정과 저장 데이터를 삭제합니다. 이 작업은 되돌릴 수 없습니다.',
    deleteAccountConfirm: '정말 삭제하시겠습니까?',
    googleConsent: 'Google로 계속하면 이용약관 및 개인정보처리방침에 동의하며, 처음 이용하는 경우 자동 가입됩니다.',
    googleLinkButton: 'Google 계정 연결',
    googleVerifyPassword: '비밀번호 확인',
    googleVerifiedSession: '비밀번호 확인 완료. 로그아웃 전까지 Google 계정을 연결할 수 있습니다.',
    googleSetup: '새 아이디·비밀번호 설정',
    googleSetupHint: '새 아이디와 비밀번호를 설정하거나, 이미 이용하던 계정에 Google을 연동할 수 있습니다.',
    googleUsernameHint: '자동 생성된 아이디는 한 번만 변경할 수 있습니다.',
    googleRename: '아이디 변경 (1회)',
    googleExisting: '기존 계정 연동',
    googleExistingHint: '기존 계정으로 로그인하고 Google을 연결합니다. 기존 저장 데이터는 유지되며, 현재 Google 계정의 데이터는 백업으로 보관됩니다. 비밀번호를 설정한 뒤에는 이 기능을 사용할 수 없습니다.',
    googleExistingConfirm: '기존 계정으로 전환하고 현재 계정 데이터를 백업하는 데 동의합니다.',
    googleBackup: '연결 전 Google 계정 데이터 내려받기',
  },
  ja: {
    localeBadge: 'JA',
    accountNoun: 'アカウント',
    close: '閉じる',
    authTabsLabel: '認証方法',
    loginTitle: 'ログイン',
    registerTitle: '新規登録',
    recoverTitle: 'パスワード再発行',
    changeTitle: '新しいパスワード設定',
    loginDescription: 'ユーザー名または登録済みメールアドレスでログインできます。',
    registerDescription: '必須項目はユーザー名とパスワードのみで、メールアドレスは任意です。',
    recoverDescription: 'メールアドレスが登録されたアカウントに、30分有効な仮パスワードを送信します。',
    changeDescription: '続行するには、新しいパスワードを設定してください。',
    usernameLabel: 'ユーザー名',
    usernamePlaceholder: '英字、数字、_',
    emailLabel: 'メールアドレス',
    emailOptionalHint: '任意・ログイン/再発行用',
    loginIdentifierLabel: 'ユーザー名またはメールアドレス',
    recoverIdentifierLabel: 'ユーザー名または登録済みメールアドレス',
    loginIdentifierPlaceholder: 'ユーザー名またはメールアドレス',
    recoverIdentifierPlaceholder: 'アカウント検索',
    passwordLabel: 'パスワード',
    newPasswordLabel: '新しいパスワード',
    passwordPlaceholder: 'パスワード',
    newPasswordPlaceholder: '10文字以上',
    passwordConfirmLabel: 'パスワード確認',
    newPasswordConfirmLabel: '新しいパスワード確認',
    passwordConfirmPlaceholder: 'もう一度入力',
    inviteCodeLabel: '招待コード',
    optionalShort: '任意',
    inviteCodePlaceholder: '招待コードを入力',
    loading: 'ログイン状態を確認中…',
    editProfile: '情報修正',
    logout: 'ログアウト',
    accountCopy: 'ログインすると、このサイトの保存データをアカウントと同期できます。',
    authButton: 'ログイン・新規登録',
    forgotPassword: 'パスワードをお忘れですか？',
    backToLogin: 'ログインに戻る',
    loginAction: 'ログイン',
    registerAction: '登録する',
    recoverAction: '仮パスワードを受け取る',
    changePasswordAction: 'パスワード変更',
    processing: '処理中…',
    saveAction: '保存',
    saving: '保存中…',
    profileTitle: '情報修正',
    profileDescriptionWithInvite: 'メールアドレスと招待コードを登録または変更できます。',
    profileDescriptionEmailOnly: 'メールアドレスを登録または変更できます。',
    autoSaveLabel: '自動保存',
    autoSaveHint: '',
    inviteCodeRegistered: '招待コード登録済み',
    conflictMessage: 'ログイン中のアカウントデータとこのブラウザのローカルデータが異なります。使用するデータを選んでください。',
    conflictLocal: 'ローカル',
    conflictRemote: 'クラウド',
    conflictMerge: '取得する (データを統合)',
    conflictUseRemote: 'クラウドデータを使用',
    conflictUploadLocal: 'ローカルデータを使用',
    conflictOverwriteWarningRemote: '本当に既存のローカルデータをクラウドデータで上書きしますか？\n既存のローカルデータはすべて削除され、元に戻すことはできません。',
    conflictOverwriteWarningLocal: '本当に既存のクラウドデータをローカルデータで上書きしますか？\n既存のクラウドデータはすべて削除され、元に戻すことはできません。',
    termsAgreement: 'に同意します。',
    termsLink: '利用規約とプライバシーポリシー',
    googleTitle: 'Google アカウント',
    googleRegisterDescription: '初めてGoogleでログインすると、ランダムなユーザー名で登録されます。',
    googleLinkDescription: 'Googleを連携するには、まず現在のパスワードを確認してください。',
    googleLinked: '連携済みの Google アカウント',
    googleUnlink: 'Google の連携を解除',
    googleSetPassword: 'パスワードを設定',
    googlePasswordHint: 'パスワードを設定するとユーザー名でもログインできます。既存アカウントへの連携はパスワード設定前に行ってください。',
    googleRetry: 'Google 認証をやり直す',
    googleLoadError: 'Google ログインを読み込めませんでした。もう一度お試しください。',
    passwordMismatchError: 'パスワード確認が一致しません。',
    tempPasswordNotice: '仮パスワードでログインしました。新しいパスワードを設定してください。',
    genericRequestError: 'リクエストを処理できませんでした。',
    profileSaveError: '情報を保存できませんでした。',
    invalidStorageTokenError: '保存サーバーの認証応答が正しくありません。',
    storageApiMissingError: 'アカウント保存 API アドレスが設定されていません。',
    storageSyncError: 'ユーザーデータを同期できませんでした。',
    deleteAccountAction: '退会する',
    deleteAccountTitle: 'アカウント削除',
    deleteAccountDescription: 'アカウントを削除するにはパスワードを入力してください。この操作は取り消せません。',
    deleteAccountGoogleDescription: 'Googleでログインしたこのアカウントと保存データを削除します。この操作は取り消せません。',
    deleteAccountConfirm: '本当に削除しますか？',
    googleConsent: 'Googleで続行すると利用規約とプライバシーポリシーに同意し、初回は自動登録されます。',
    googleLinkButton: 'Googleアカウントを連携',
    googleVerifyPassword: 'パスワードを確認',
    googleVerifiedSession: '確認済みです。ログアウトするまでGoogleアカウントを連携できます。',
    googleSetup: '新しいユーザー名・パスワードを設定',
    googleSetupHint: '新しいユーザー名とパスワードを設定するか、既存アカウントにGoogleを連携できます。',
    googleUsernameHint: '自動生成されたユーザー名は1回だけ変更できます。',
    googleRename: 'ユーザー名を変更（1回）',
    googleExisting: '既存アカウントに連携',
    googleExistingHint: '既存アカウントでログインしてGoogleを連携します。既存の保存データは維持され、現在のGoogleアカウントのデータはバックアップされます。パスワード設定後は利用できません。',
    googleExistingConfirm: '既存アカウントへの切り替えと現在のデータのバックアップに同意します。',
    googleBackup: '連携前のGoogleアカウントデータをダウンロード',
  },
  en: {
    localeBadge: 'EN',
    accountNoun: 'account',
    close: 'Close',
    authTabsLabel: 'Auth mode',
    loginTitle: 'Sign in',
    registerTitle: 'Create account',
    recoverTitle: 'Reset password',
    changeTitle: 'Set new password',
    loginDescription: 'You can sign in with your username or registered email address.',
    registerDescription: 'Only a username and password are required. Email is optional.',
    recoverDescription: 'A temporary password valid for 30 minutes will be sent to the email linked to this account.',
    changeDescription: 'Set a new password to continue.',
    usernameLabel: 'Username',
    usernamePlaceholder: 'Letters, numbers, _',
    emailLabel: 'Email',
    emailOptionalHint: 'Optional · sign-in/password reset',
    loginIdentifierLabel: 'Username or email',
    recoverIdentifierLabel: 'Username or registered email',
    loginIdentifierPlaceholder: 'Username or email',
    recoverIdentifierPlaceholder: 'Find account',
    passwordLabel: 'Password',
    newPasswordLabel: 'New password',
    passwordPlaceholder: 'Password',
    newPasswordPlaceholder: '10 characters or more',
    passwordConfirmLabel: 'Confirm password',
    newPasswordConfirmLabel: 'Confirm new password',
    passwordConfirmPlaceholder: 'Enter it again',
    inviteCodeLabel: 'Invite code',
    optionalShort: 'Optional',
    inviteCodePlaceholder: 'Enter invite code',
    loading: 'Checking sign-in status…',
    editProfile: 'Edit profile',
    logout: 'Sign out',
    accountCopy: 'Sign in to sync this site’s saved data with your account.',
    authButton: 'Sign in · Create account',
    forgotPassword: 'Forgot your password?',
    backToLogin: 'Back to sign in',
    loginAction: 'Sign in',
    registerAction: 'Create account',
    recoverAction: 'Send temporary password',
    changePasswordAction: 'Change password',
    processing: 'Processing…',
    saveAction: 'Save',
    saving: 'Saving…',
    profileTitle: 'Edit profile',
    profileDescriptionWithInvite: 'You can add or update your email and invite code.',
    profileDescriptionEmailOnly: 'You can add or update your email.',
    autoSaveLabel: 'Auto save',
    autoSaveHint: '',
    inviteCodeRegistered: 'Invite code registered',
    conflictMessage: 'Your signed-in account data and this browser’s local data are different. Choose which data to use.',
    conflictLocal: 'Local',
    conflictRemote: 'Cloud',
    conflictMerge: 'Fetch (Merge data)',
    conflictUseRemote: 'Use cloud data',
    conflictUploadLocal: 'Use local data',
    conflictOverwriteWarningRemote: 'Are you sure you want to overwrite your local data with the cloud data?\nYour existing local data will be deleted and cannot be recovered.',
    conflictOverwriteWarningLocal: 'Are you sure you want to overwrite your cloud data with your local data?\nYour existing cloud data will be deleted and cannot be recovered.',
    termsAgreement: ' I agree to the ',
    termsLink: 'Terms and Privacy Policy',
    googleTitle: 'Google account',
    googleRegisterDescription: 'Your first Google sign-in creates an account with a random username.',
    googleLinkDescription: 'Verify your current password before linking Google.',
    googleLinked: 'Linked Google account',
    googleUnlink: 'Unlink Google',
    googleSetPassword: 'Set a password',
    googlePasswordHint: 'Set a password to sign in with your username too. Link an existing account before setting a password.',
    googleRetry: 'Restart Google sign-in',
    googleLoadError: 'Could not load Google sign-in. Please try again.',
    passwordMismatchError: 'The password confirmation does not match.',
    tempPasswordNotice: 'You signed in with a temporary password. Please set a new one.',
    genericRequestError: 'The request could not be completed.',
    profileSaveError: 'Your profile could not be saved.',
    invalidStorageTokenError: 'The storage server authentication response was invalid.',
    storageApiMissingError: 'The account storage API URL is not configured.',
    storageSyncError: 'User data could not be synchronized.',
    deleteAccountAction: 'Delete account',
    deleteAccountTitle: 'Delete account',
    deleteAccountDescription: 'Enter your password to delete your account. This action cannot be undone.',
    deleteAccountGoogleDescription: 'This deletes the account you signed in to with Google and its saved data. This action cannot be undone.',
    deleteAccountConfirm: 'Are you sure you want to delete?',
    googleConsent: 'Continuing with Google accepts the Terms and Privacy Policy and creates an account on your first sign-in.',
    googleLinkButton: 'Link Google account',
    googleVerifyPassword: 'Verify password',
    googleVerifiedSession: 'Password verified. Google linking is enabled until you sign out.',
    googleSetup: 'Set a new username and password',
    googleSetupHint: 'Set a new username and password, or link Google to an account you already use.',
    googleUsernameHint: 'You can change your generated username once.',
    googleRename: 'Change username (once)',
    googleExisting: 'Link an existing account',
    googleExistingHint: 'Sign in to your existing account and link Google. Its saved data stays unchanged, and this Google account’s data is kept as a backup. Link before setting a password.',
    googleExistingConfirm: 'I agree to switch to the existing account and back up this account’s data.',
    googleBackup: 'Download data from the previous Google account',
  },
};

const normalizeLoginLocale = (locale?: string): LoginLocale => {
  const normalized = locale?.toLowerCase();
  if (normalized === 'jp' || normalized?.startsWith('ja')) return 'ja';
  if (normalized?.startsWith('en')) return 'en';
  return 'ko';
};

const AuthContext = createContext<AuthContextValue | null>(null);
const StorageContext = createContext<StorageClient | null>(null);
const LoginUiContext = createContext<LoginUiOptions>({
  showInviteCode: true,
  locale: 'ko',
  text: LOGIN_TEXT.ko,
});
const DEFAULT_AUTH_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TOKEN_REFRESH_SKEW_MS = 60_000;

export function createAuthClient(
  baseUrl: string,
  text: LoginText = LOGIN_TEXT.ko,
  fetchImpl: typeof fetch = fetch,
) {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');
  const url = (path: string) => `${normalizedBaseUrl}${path}`;
  const request = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetchImpl(url(path), {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body?.message || text.genericRequestError), { status: response.status });
    return body as T;
  };

  return {
    url,
    request,
    getSession: () => request<{ user: AuthUser | null }>('/api/auth/session'),
    login: (identifier: string, password: string) => request<AuthResult>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
    register: (input: RegisterInput) => request<AuthResult>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
    recoverPassword: (identifier: string) => request<AuthResult>('/api/auth/recover', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),
    changePassword: (newPassword: string) => request<AuthResult>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
    updateProfile: (input: ProfileInput) => request<AuthResult>('/api/account/profile', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
    deleteAccount: (password: string) => request<unknown>('/api/account/delete', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
    logout: () => request<unknown>('/api/auth/logout', {
      method: 'POST',
      body: '{}',
    }),
  };
}

function createStorageClient(
  authClient: AuthClient,
  storageBaseUrl: string,
  text: LoginText = LOGIN_TEXT.ko,
  cacheKey = 'sekai-auth-cache-v1',
) {
  const baseUrl = storageBaseUrl.replace(/\/$/, '');
  let cachedToken: { accessToken: string; userId: string; refreshAt: number } | null = null;
  let tokenRequest: { userId: string; promise: Promise<string> } | null = null;
  let serverSupportsEncoding = false;
  const canUseEncoding = () => typeof Worker === 'function'
    && typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const adapters = new Map<string, LocalStateAdapter<any>>();
  const restoreKey = (userId: string) => `${cacheKey}:google-restore:${userId}`;
  const backupKey = (userId: string) => `${cacheKey}:google-backup:${userId}`;
  type Restore = { sourceUserId: string; restored: string[] };
  const restoreMemory = new Map<string, Restore>();
  const backupMemory = new Map<string, Record<string, unknown>>();
  const readRestore = (userId: string): Restore | null =>
    readJsonStorage(restoreKey(userId), restoreMemory.get(userId) || null);
  const readBackup = (userId: string): Record<string, unknown> =>
    readJsonStorage(backupKey(userId), backupMemory.get(userId) || {});
  const backupLocal = (namespace: string, userId: string, adapter: LocalStateAdapter<any>) => {
    const backup = readBackup(userId);
    const sourceUserId = readRestore(userId)?.sourceUserId;
    const key = `${sourceUserId}:${namespace}`;
    if (!(key in backup)) {
      backup[key] = { sourceUserId, namespace, data: adapter.read(), backedUpAt: new Date().toISOString() };
      backupMemory.set(userId, backup);
    }
    return writeJsonStorage(backupKey(userId), backup);
  };
  const ownerKey = (namespace: string) => `${cacheKey}:owner:${namespace}`;
  const owners = new Map<string, string>();
  const ownerOf = (namespace: string) => {
    const hostKey = adapters.get(namespace)?.ownerKey;
    return (hostKey && readStorageItem(hostKey))
      || readStorageItem(ownerKey(namespace), owners.get(namespace) || null);
  };
  const markOwner = (namespace: string, userId: string) => {
    const key = adapters.get(namespace)?.ownerKey || ownerKey(namespace);
    const previous = readStorageItem(key);
    if (previous !== userId && !writeStorageItem(key, userId)) {
      throw new Error(text.storageSyncError);
    }
    owners.set(namespace, userId);
  };
  const draftKey = (namespace: string, userId: string) => `${cacheKey}:pending:${userId}:${namespace}`;
  const needsLinkedAccountRestore = (namespace: string, userId: string) => {
    const restore = readRestore(userId);
    const owner = ownerOf(namespace);
    return Boolean((restore && !restore.restored.includes(namespace)) || (owner && owner !== userId));
  };

  const requestToken = async (userId: string, forceRefresh = false) => {
    if (
      !forceRefresh
      && cachedToken?.userId === userId
      && cachedToken.refreshAt > Date.now()
    ) {
      return cachedToken.accessToken;
    }

    if (!tokenRequest || tokenRequest.userId !== userId || forceRefresh) {
      const promise = authClient.request<{
        accessToken: string;
        expiresIn: number;
        userId: string;
      }>('/api/auth/storage-token', {
        method: 'POST',
        body: '{}',
      }).then((token) => {
        if (
          typeof token.accessToken !== 'string'
          || typeof token.expiresIn !== 'number'
          || token.userId !== userId
        ) {
          throw Object.assign(new Error(text.invalidStorageTokenError), { status: 401 });
        }
        cachedToken = {
          accessToken: token.accessToken,
          userId,
          refreshAt: Date.now() + Math.max(
            1_000,
            token.expiresIn * 1000 - TOKEN_REFRESH_SKEW_MS,
          ),
        };
        return token.accessToken;
      });
      tokenRequest = { userId, promise };
      void promise.then(() => {
        if (tokenRequest?.promise === promise) tokenRequest = null;
      }, () => {
        if (tokenRequest?.promise === promise) tokenRequest = null;
      });
    }
    return tokenRequest.promise;
  };

  const request = async <T,>(
    path: string,
    userId: string,
    init?: RequestInit,
    retry = true,
  ): Promise<T> => {
    if (!baseUrl) throw new Error(text.storageApiMissingError);
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${await requestToken(userId, !retry)}`);
    if (init?.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const wirePath = canUseEncoding()
      ? `${path}${path.includes('?') ? '&' : '?'}stateEncoding=${STATE_ENCODING}` : path;
    const response = await fetch(`${baseUrl}${wirePath}`, { ...init, headers });
    if (response.status === 401 && retry) {
      cachedToken = null;
      return request<T>(path, userId, init, false);
    }
    const body = response.status === 204
      ? null
      : await response.json().catch(() => ({}));
    if (body?.stateEncoding === STATE_ENCODING) serverSupportsEncoding = true;
    if (body?.state?.dataEncoding !== undefined) {
      const { unpackRemoteState } = await import('./stateCodecClient.js');
      body.state = await unpackRemoteState(body.state);
    }
    if (!response.ok) {
      throw Object.assign(new Error(body?.message || text.storageSyncError), {
        status: response.status,
        // A 409 carries the newer server state so callers can merge onto it.
        state: body?.state ?? null,
      });
    }
    return body as T;
  };

  return {
    configured: Boolean(baseUrl),
    registerLocalAdapter: (namespace: string, adapter: LocalStateAdapter<any>) => {
      adapters.set(namespace, adapter);
      return () => { if (adapters.get(namespace) === adapter) adapters.delete(namespace); };
    },
    beginLinkedAccountRestore: (sourceUserId: string, userId: string) => {
      const restore = { sourceUserId, restored: [] };
      restoreMemory.set(userId, restore);
      writeJsonStorage(restoreKey(userId), restore);
      // Capture even disabled namespaces before user-dependent adapters change.
      adapters.forEach((adapter, namespace) => backupLocal(namespace, userId, adapter));
    },
    needsLinkedAccountRestore,
    markOwner,
    ownerOf,
    readLinkedAccountBackup: readBackup,
    restoreLinkedAccountState: <T,>(namespace: string, userId: string, adapter: LocalStateAdapter<T>, remote: T | undefined, pending?: { owner: string; data: T }): T => {
      // Never discard unsynced local data if this browser cannot keep its backup.
      const restore = readRestore(userId);
      const linking = restore && !restore.restored.includes(namespace);
      const owner = ownerOf(namespace);
      const dirty = adapter.dirtyKey || `${adapter.keys[0] || namespace}:account-dirty`;
      if (linking && !backupLocal(namespace, userId, adapter)) throw new Error(text.storageSyncError);
      if (!linking && owner && owner !== userId && (readStorageItem(dirty) === '1' || pending?.owner === owner)) {
        const data = pending?.owner === owner ? pending.data : adapter.read();
        if (!writeJsonStorage(draftKey(namespace, owner), { data })) throw new Error(text.storageSyncError);
      }
      const draft = !linking && readJsonStorage(draftKey(namespace, userId), null);
      let next = draft ? draft.data as T : remote;
      if (next === undefined) {
        const storedKeys = Object.keys(readStorageEntries());
        for (const pattern of adapter.keys) {
          const keys = pattern.endsWith('*')
            ? storedKeys.filter((key) => key.startsWith(pattern.slice(0, -1))) : [pattern];
          for (const key of keys) if (!removeStorageItem(key)) throw new Error(text.storageSyncError);
        }
        next = adapter.read();
      }
      if (adapter.write(next) === false) throw new Error(text.storageSyncError);
      if (draft) writeStorageItem(dirty, '1');
      else removeStorageItem(dirty);
      markOwner(namespace, userId);
      if (draft) removeStorageItem(draftKey(namespace, userId));
      if (restore) {
        restore.restored = Array.from(new Set([...restore.restored, namespace]));
        restoreMemory.set(userId, restore);
        writeJsonStorage(restoreKey(userId), restore);
      }
      return next;
    },
    getState: async <T,>(namespace: string, userId: string) => {
      const result = await request<{ state: RemoteUserState<T> | null }>(
        `/v1/states/${encodeURIComponent(namespace)}`,
        userId,
      );
      if (!result || (result.state !== null && (!Number.isSafeInteger(result.state?.revision) || result.state.revision < 1))) {
        throw Object.assign(new Error(text.storageSyncError), { status: 502 });
      }
      return result.state;
    },
    putState: async <T,>(
      namespace: string,
      data: T,
      userId: string,
      options: { expectedRevision?: number } = {},
    ) => {
      // Do not send compressed data until this endpoint advertises support.
      // An older backend can safely serve a new frontend during deployment.
      // Hidden-page flushes must not wait for a Worker/chunk to start up.
      const body = serverSupportsEncoding && canUseEncoding()
        && (typeof document === 'undefined' || document.visibilityState !== 'hidden')
        ? await (await import('./stateCodecClient.js')).prepareStateRequest(data, options.expectedRevision)
        : JSON.stringify({ data, expectedRevision: options.expectedRevision });
      const result = await request<{ state: RemoteUserState<T> }>(
        `/v1/states/${encodeURIComponent(namespace)}`,
        userId,
        {
          method: 'PUT',
          body,
        },
      );
      return result.state;
    },
  };
}

function isSameAuthUser(a: AuthUser | null, b: AuthUser | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function createSessionCache(key: string, ttlMs: number) {
  const read = () => {
    if (typeof window === 'undefined') return null;
    const parsed = readJsonStorage(key, null, (value: unknown) => (
      Boolean(value)
      && typeof value === 'object'
      && typeof (value as { expiresAt?: unknown }).expiresAt === 'number'
      && ('user' in (value as object))
    ));
    if (!parsed || parsed.expiresAt <= Date.now()) {
      removeStorageItem(key);
      return null;
    }
    return parsed as { user: AuthUser | null; expiresAt: number };
  };
  const write = (user: AuthUser | null) => {
    if (typeof window === 'undefined') return;
    writeJsonStorage(key, {
      user,
      expiresAt: Date.now() + ttlMs,
    });
  };
  const clear = () => {
    if (typeof window !== 'undefined') removeStorageItem(key);
  };
  return { key, read, write, clear };
}

type LoginProviderProps = {
  children: ReactNode;
  authBaseUrl: string;
  storageBaseUrl: string;
  cacheKey?: string;
  cacheTtlMs?: number;
  showInviteCode?: boolean;
  locale?: string;
  googleClientId?: string;
};

export function LoginProvider({
  children,
  authBaseUrl,
  storageBaseUrl,
  cacheKey = 'sekai-auth-cache-v1',
  cacheTtlMs = DEFAULT_AUTH_CACHE_TTL_MS,
  showInviteCode = true,
  locale = 'ko',
  googleClientId = '',
}: LoginProviderProps) {
  const resolvedLocale = useMemo(() => normalizeLoginLocale(locale), [locale]);
  const text = useMemo(() => LOGIN_TEXT[resolvedLocale], [resolvedLocale]);
  const authClient = useMemo(() => createAuthClient(authBaseUrl, text), [authBaseUrl, text]);
  const storageClient = useMemo(
    () => createStorageClient(authClient, storageBaseUrl, text, cacheKey),
    [authClient, storageBaseUrl, text, cacheKey],
  );
  const cache = useMemo(() => createSessionCache(cacheKey, cacheTtlMs), [cacheKey, cacheTtlMs]);
  const uiOptions = useMemo<LoginUiOptions>(() => ({
    showInviteCode,
    locale: resolvedLocale,
    text,
  }), [resolvedLocale, showInviteCode, text]);
  const initialCacheRef = useRef(cache.read());
  const [user, setUserState] = useState<AuthUser | null>(initialCacheRef.current?.user || null);
  // Session refreshes and cross-tab cache events return a fresh object for the
  // same account. Keep the previous identity so account-state hooks do not
  // re-run their bootstrap (one extra GET per namespace) on every page load.
  const setUser = useCallback((nextUser: AuthUser | null) => {
    setUserState((previous) => (isSameAuthUser(previous, nextUser) ? previous : nextUser));
  }, []);
  const [loading, setLoading] = useState(true);
  const authGeneration = useRef(0);

  const commitUser = useCallback((nextUser: AuthUser | null) => {
    authGeneration.current++;
    setUser(nextUser);
    cache.write(nextUser);
  }, [cache]);

  const refreshSession = useCallback(async () => {
    try {
      const generation = authGeneration.current;
      const result = await authClient.getSession();
      if (generation !== authGeneration.current) return;
      if (result.user) commitUser(result.user);
      else {
        cache.clear();
        setUser(null);
      }
    } catch {
      // Keep the last verified local user during transient deploy/network
      // failures. A successful { user: null } response still signs out below.
    } finally {
      setLoading(false);
    }
  }, [authClient, cache, commitUser]);

  useEffect(() => {
    void refreshSession();
    return () => { authGeneration.current++; };
  }, [refreshSession]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== cache.key) return;
      authGeneration.current++;
      setUser(cache.read()?.user || null);
      setLoading(false);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [cache]);

  const login = useCallback(async (identifier: string, password: string) => {
    const result = await authClient.login(identifier, password);
    commitUser(result.user || null);
    return result;
  }, [authClient, commitUser]);
  const register = useCallback(async (input: RegisterInput) => {
    const result = await authClient.register(input);
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const recoverPassword = useCallback(
    (identifier: string) => authClient.recoverPassword(identifier),
    [authClient],
  );
  const changePassword = useCallback(async (newPassword: string) => {
    const result = await authClient.changePassword(newPassword);
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const updateProfile = useCallback(async (input: ProfileInput) => {
    const result = await authClient.updateProfile(input);
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const updateFriendCode = useCallback(async (friendCode: string | null, saveFriendCode: boolean): Promise<AuthResult> => {
    const result = await authClient.request<AuthResult>('/api/account/friend-code', {
      method: 'POST',
      body: JSON.stringify({ friendCode, saveFriendCode }),
    });
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const googleChallengeRequests = useRef(new Map<string, Promise<{ nonce: string }>>());
  const prepareGoogle = useCallback((action: GoogleAction) => {
    const key = `${user?.id || ''}:${action}`;
    const pending = googleChallengeRequests.current.get(key);
    if (pending) return pending;
    // StrictMode/remounts may start the same request twice. One response must
    // establish both the HttpOnly cookie and the nonce used by the Google button.
    const request = authClient.request<{ nonce: string }>('/api/auth/google/challenge', {
      method: 'POST', body: JSON.stringify({ action }),
    }).finally(() => { googleChallengeRequests.current.delete(key); });
    googleChallengeRequests.current.set(key, request);
    return request;
  }, [authClient, user?.id]);
  const authenticateGoogle = useCallback(async (input: GoogleAuthInput) => {
    const result = await authClient.request<AuthResult>('/api/auth/google', {
      method: 'POST', body: JSON.stringify(input),
    });
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const unlinkGoogle = useCallback(async (currentPassword: string) => {
    const result = await authClient.request<AuthResult>('/api/account/google/unlink', {
      method: 'POST', body: JSON.stringify({ currentPassword }),
    });
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser]);
  const googleAccountAction = useCallback(async (action: 'verify-password' | 'username' | 'password' | 'link-existing', input: Record<string, unknown>) => {
    const result = await authClient.request<AuthResult>(`/api/account/google/${action}`, { method: 'POST', body: JSON.stringify(input) });
    if (action === 'link-existing' && user && result.user) {
      storageClient.beginLinkedAccountRestore(user.id, result.user.id);
    }
    if (result.user) commitUser(result.user);
    return result;
  }, [authClient, commitUser, storageClient, user]);
  const downloadGoogleBackup = useCallback(async () => {
    const result = await authClient.request<Record<string, unknown>>('/api/account/google/backup', { method: 'POST', body: '{}' });
    const backup = { ...result, localStates: user ? storageClient.readLinkedAccountBackup(user.id) : {} };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'google-account-backup.json'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [authClient, storageClient, user]);
  const deleteAccount = useCallback(async (password: string) => {
    await authClient.deleteAccount(password);
    authGeneration.current++;
    cache.clear();
    setUser(null);
  }, [authClient, cache]);
  const logout = useCallback(async () => {
    await authClient.logout();
    authGeneration.current++;
    cache.clear();
    setUser(null);
  }, [authClient, cache]);

  const value = useMemo<AuthContextValue>(() => ({
    googleClientId,
    prepareGoogle,
    authenticateGoogle,
    unlinkGoogle,
    googleAccountAction,
    downloadGoogleBackup,
    user,
    loading,
    login,
    register,
    recoverPassword,
    changePassword,
    updateProfile,
    updateFriendCode,
    deleteAccount,
    logout,
    refreshSession,
  }), [
    googleClientId,
    prepareGoogle,
    authenticateGoogle,
    unlinkGoogle,
    googleAccountAction,
    downloadGoogleBackup,
    user,
    loading,
    login,
    register,
    recoverPassword,
    changePassword,
    updateProfile,
    updateFriendCode,
    deleteAccount,
    logout,
    refreshSession,
  ]);

  return (
    <LoginUiContext.Provider value={uiOptions}>
      <StorageContext.Provider value={storageClient}>
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
      </StorageContext.Provider>
    </LoginUiContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within LoginProvider');
  return context;
}

function useLoginUiOptions() {
  return useContext(LoginUiContext);
}

export function useUserStateApi() {
  const storageClient = useContext(StorageContext);
  if (!storageClient) throw new Error('useUserStateApi must be used within LoginProvider');
  return useMemo(() => ({
    isUserStateSyncConfigured: () => storageClient.configured,
    getUserState: storageClient.getState,
    putUserState: storageClient.putState,
    registerLocalAdapter: storageClient.registerLocalAdapter,
    needsLinkedAccountRestore: storageClient.needsLinkedAccountRestore,
    restoreLinkedAccountState: storageClient.restoreLinkedAccountState,
  }), [storageClient]);
}

export type LocalStateAdapter<T> = {
  keys: string[];
  dirtyKey?: string;
  ownerKey?: string;
  read: () => T;
  write: (value: T) => void | boolean;
};

export type AccountStateConflictChoice = 'merge' | 'remote' | 'local';
export type AccountStateSyncStatus =
  | 'local-only'
  | 'loading'
  | 'ready'
  | 'conflict'
  | 'saving'
  | 'error';

export type RemoteUserState<T> = {
  namespace: string;
  data: T;
  revision: number;
  updatedAt: string;
};

export function createJsonLocalStorageAdapter<T>({
  key,
  fallback,
  normalize = (value) => value,
}: {
  key: string;
  fallback: T;
  normalize?: (value: T) => T;
}): LocalStateAdapter<T> {
  return {
    keys: [key],
    dirtyKey: `${key}:account-dirty`,
    read: () => {
      if (typeof window === 'undefined') return normalize(fallback);
      return normalize(readJsonStorage(key, fallback) as T);
    },
    write: (value) => {
      if (typeof window !== 'undefined') {
        return writeJsonStorage(key, normalize(value));
      }
    },
  };
}

type UseAccountStateOptions<T> = {
  namespace: string;
  storage: LocalStateAdapter<T>;
  normalize?: (value: T) => T;
  validate?: (value: unknown) => value is T;
  isEmpty: (value: T) => boolean;
  hasLocalOnly: (local: T, remote: T, dirty: boolean) => boolean;
  isConflict?: (local: T, remote: T, dirty: boolean) => boolean;
  merge: (local: T, remote: T, context?: { remoteUpdatedAt: string }) => T;
  mergeBeforeSync?: boolean;
  enabled?: boolean;
  saveDelayMs?: number;
  retryDelayMs?: number;
  localPollMs?: number;
  refreshOnFocus?: boolean;
  refreshDelayMs?: number;
  refreshMinIntervalMs?: number;
  flushOnHide?: boolean;
  onExternalStateApplied?: (source: 'remote' | 'merge') => void;
  logLabel?: string;
};

const identity = <T,>(value: T) => value;

// The server rejects these saves for their content (for example an oversized
// snapshot), so repeating the same request cannot succeed.
const isRetryableSyncError = (error: unknown) => {
  const status = (error as { status?: unknown } | null)?.status;
  return status === undefined || status === 408 || status === 429 || (typeof status === 'number' && status >= 500);
};

const getLoginInstanceId = () => {
  if (typeof window === 'undefined') return '';
  let id = readStorageItem('login-instance-id');
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
    writeStorageItem('login-instance-id', id);
  }
  return id;
};

export function useAccountState<T>(options: UseAccountStateOptions<T>) {
  const { user, loading } = useAuth();
  const storageClient = useContext(StorageContext);
  if (!storageClient) throw new Error('useAccountState must be used within LoginProvider');
  const optionsRef = useRef(options);
  optionsRef.current = options;
  useEffect(() => storageClient.registerLocalAdapter(options.namespace, options.storage), [storageClient, options.namespace, options.storage]);
  const normalizeInitial = options.normalize || identity<T>;
  const [value, setValueState] = useState<T>(() => normalizeInitial(options.storage.read()));
  const valueRef = useRef(value);
  const scope = JSON.stringify([user?.id, options.namespace]);
  const activeScope = useRef(scope);
  activeScope.current = scope;
  const serverRevision = useRef<{ scope: string; revision: number } | null>(null);
  const memoryOnly = useRef(false);
  const memoryOwner = useRef<string | undefined>(undefined);
  const writingLocal = useRef(false);
  const awaitingChoice = useRef(false);
  const blockedSave = useRef(false);
  const retryCount = useRef(0);
  const retryKind = useRef<'load' | 'save' | null>(null);
  const changeVersionRef = useRef(0);
  const externalSaveVersionRef = useRef(0);
  const uploadChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingUploadsRef = useRef<Map<string, Promise<void>>>(new Map());
  const saveTimerRef = useRef<number | undefined>(undefined);
  const lastRemoteAttemptAtRef = useRef(0);
  const syncReadyRef = useRef(false);
  const lastSyncedRef = useRef('');
  const [syncEpoch, setSyncEpoch] = useState(0);
  const [retryEpoch, setRetryEpoch] = useState(0);
  const [conflict, setConflict] = useState<{ local: T; remote: T } | null>(null);
  const [status, setStatus] = useState<AccountStateSyncStatus>(user ? 'loading' : 'local-only');
  const conflictRetryTimerRef = useRef<number | undefined>(undefined);
  const normalize = useCallback(
    (next: T) => (optionsRef.current.normalize || identity<T>)(next),
    [],
  );
  const serialize = useCallback((next: T) => JSON.stringify(normalize(next)), [normalize]);
  const dirtyKey = options.storage.dirtyKey
    || `${options.storage.keys[0] || options.namespace}:account-dirty`;

  const retry = useCallback(() => {
    window.clearTimeout(conflictRetryTimerRef.current);
    const kind = retryKind.current;
    retryKind.current = null;
    if (kind === 'load') setRetryEpoch(epoch => epoch + 1);
    if (kind === 'save') setSyncEpoch(epoch => epoch + 1);
  }, []);

  const scheduleRetry = useCallback((error: unknown, kind: 'load' | 'save') => {
    if (activeScope.current !== scope) return;
    setStatus('error');
    window.clearTimeout(conflictRetryTimerRef.current);
    retryKind.current = null;
    if (!isRetryableSyncError(error)) return;
    retryKind.current = kind;
    const delay = Math.min(120_000, (optionsRef.current.retryDelayMs ?? 10_000) * 2 ** Math.min(8, retryCount.current++));
    conflictRetryTimerRef.current = window.setTimeout(retry, delay);
  }, [retry, scope]);

  useEffect(() => {
    const wake = () => { if (retryKind.current && document.visibilityState !== 'hidden') retry(); };
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    return () => {
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      window.clearTimeout(conflictRetryTimerRef.current);
      retryKind.current = null;
      retryCount.current = 0;
    };
  }, [retry, scope, options.enabled]);

  const persistLocal = useCallback((next: T) => {
    const adapter = optionsRef.current.storage;
    const result = adapter.write(next);
    return result === undefined ? serialize(adapter.read()) === serialize(next) : result;
  }, [serialize]);

  const writeLocal = useCallback((next: T, markDirty: boolean) => {
    const normalized = normalize(next);
    valueRef.current = normalized;
    if (markDirty) blockedSave.current = false;
    try {
      writingLocal.current = true;
      memoryOnly.current = !persistLocal(normalized);
    } catch (error) {
      memoryOnly.current = true;
      // Storage can be blocked by privacy settings or fail when its quota is full.
      // Keep the in-memory state usable even when persistence is unavailable.
      console.warn(`${optionsRef.current.logLabel || optionsRef.current.namespace} 로컬 저장 실패:`, error);
    } finally {
      writingLocal.current = false;
      memoryOwner.current = memoryOnly.current ? user?.id || storageClient.ownerOf(optionsRef.current.namespace) || undefined : undefined;
    }
    if (markDirty && typeof window !== 'undefined') {
      writeStorageItem(dirtyKey, '1');
      changeVersionRef.current += 1;
    }
    setValueState(normalized);
    return normalized;
  }, [dirtyKey, normalize, persistLocal, storageClient, user?.id]);

  const setValue = useCallback((action: SetStateAction<T>) => {
    const next = typeof action === 'function'
      ? (action as (previous: T) => T)(valueRef.current)
      : action;
    const normalized = writeLocal(next, true);
    setConflict(previous => previous ? { ...previous, local: normalized } : previous);
  }, [writeLocal]);

  const finishBootstrap = useCallback((syncedValue: T) => {
    window.clearTimeout(conflictRetryTimerRef.current);
    retryKind.current = null;
    retryCount.current = 0;
    if (user) storageClient.markOwner(optionsRef.current.namespace, user.id);
    lastSyncedRef.current = serialize(syncedValue);
    syncReadyRef.current = true;
    setStatus('ready');
    setSyncEpoch((epoch) => epoch + 1);
  }, [serialize, storageClient, user]);

  // A separate importer has already persisted the reviewed fields. Adopt its
  // local snapshot. An optional saved baseline keeps unrelated pending edits dirty.
  const acceptExternalSave = useCallback((next: T, savedValue: T = next, revision?: number) => {
    if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = undefined;
    changeVersionRef.current += 1;
    externalSaveVersionRef.current += 1;
    awaitingChoice.current = false;
    memoryOnly.current = false;
    if (typeof revision === 'number') serverRevision.current = { scope, revision };
    const normalized = normalize(next);
    valueRef.current = normalized;
    setValueState(normalized);
    setConflict(null);
    finishBootstrap(savedValue);
    if (!user) setStatus('local-only');
  }, [finishBootstrap, normalize, user, scope]);

  const upload = useCallback(async (next: T) => {
    if (!user) return;
    const normalized = normalize(next);
    const serialized = serialize(normalized);
    const pendingKey = `${scope}:${serialized}`;
    const pendingUpload = pendingUploadsRef.current.get(pendingKey);
    if (pendingUpload) {
      await pendingUpload;
      return;
    }
    const savingVersion = changeVersionRef.current;
    const externalVersion = externalSaveVersionRef.current;
    const current = optionsRef.current;
    const isCurrent = () => activeScope.current === scope && current.namespace === optionsRef.current.namespace
      && externalSaveVersionRef.current === externalVersion && !awaitingChoice.current && !blockedSave.current
      && optionsRef.current.enabled !== false && !storageClient.needsLinkedAccountRestore(current.namespace, user.id);
    const operation = uploadChainRef.current.catch(() => undefined).then(async () => {
      if (!isCurrent()) return;
      setStatus('saving');
      let version = changeVersionRef.current;
      let candidate = version === savingVersion ? normalized : valueRef.current;
      let revision = serverRevision.current?.scope === scope ? serverRevision.current.revision : 0;
      for (let attempt = 0; attempt < 3; attempt++) {
        const payload = { __wrapped: true, instanceId: getLoginInstanceId(), updatedAt: new Date().toISOString(), payload: candidate };
        try {
          const saved = await storageClient.putState(current.namespace, payload, user.id, { expectedRevision: revision });
          if (!isCurrent()) return;
          serverRevision.current = { scope, revision: saved.revision };
          if (version === changeVersionRef.current) removeStorageItem(dirtyKey);
          finishBootstrap(candidate);
          return;
        } catch (error) {
          if (!isCurrent()) return;
          const failure = error as { status?: number; state?: RemoteUserState<any> | null };
          if (failure.status !== 409) throw error;
          const row = failure.state;
          revision = row?.revision ?? 0;
          serverRevision.current = { scope, revision };
          candidate = valueRef.current;
          version = changeVersionRef.current;
          if (!row) continue;
          const raw = row.data?.__wrapped ? row.data.payload : row.data;
          if (current.validate && !current.validate(raw)) throw Object.assign(new Error('Invalid remote state'), { status: 422 });
          const remote = normalize(raw);
          if (serialize(candidate) === serialize(remote)) {
            removeStorageItem(dirtyKey);
            finishBootstrap(remote);
            return;
          }
          if (current.isConflict ? current.isConflict(candidate, remote, true) : !current.mergeBeforeSync) {
            awaitingChoice.current = true;
            syncReadyRef.current = false;
            setConflict({ local: candidate, remote });
            setStatus('conflict');
            return;
          }
          candidate = writeLocal(current.merge(candidate, remote, { remoteUpdatedAt: row.updatedAt }), true);
          version = changeVersionRef.current;
          if (serialize(candidate) === serialize(remote)) {
            removeStorageItem(dirtyKey);
            finishBootstrap(remote);
            return;
          }
        }
      }
      blockedSave.current = true;
      syncReadyRef.current = false;
      window.clearTimeout(saveTimerRef.current);
      throw Object.assign(new Error('다른 곳에서 데이터가 계속 변경되고 있습니다.'), { status: 409 });
    });

    uploadChainRef.current = operation;
    pendingUploadsRef.current.set(pendingKey, operation);
    try {
      await operation;
    } finally {
      if (pendingUploadsRef.current.get(pendingKey) === operation) {
        pendingUploadsRef.current.delete(pendingKey);
      }
    }
  }, [dirtyKey, finishBootstrap, normalize, scope, serialize, storageClient, user, writeLocal]);

  useEffect(() => {
    let cancelled = false;
    blockedSave.current = false;
    awaitingChoice.current = false;
    syncReadyRef.current = false;
    setConflict(null);
    const current = optionsRef.current;
    if (current.enabled === false || loading || !user || user.mustChangePassword || !storageClient.configured) {
      setStatus('local-only');
      return undefined;
    }
    setStatus('loading');
    const bootstrap = async () => {
      lastRemoteAttemptAtRef.current = Date.now();
      const externalVersion = externalSaveVersionRef.current;
      try {
        await uploadChainRef.current.catch(() => undefined);
        if (cancelled || awaitingChoice.current || blockedSave.current) return;
        const remoteState = await storageClient.getState<unknown>(current.namespace, user.id);
        if (cancelled || externalSaveVersionRef.current !== externalVersion) return;
        const previous = serverRevision.current;
        const advanced = previous?.scope === scope && previous.revision !== (remoteState?.revision ?? 0);
        serverRevision.current = { scope, revision: remoteState?.revision ?? 0 };
        if (storageClient.needsLinkedAccountRestore(current.namespace, user.id)) {
          const data: any = remoteState?.data;
          const payload = data?.__wrapped ? data.payload : data;
          if (remoteState && current.validate && !current.validate(payload)) {
            throw Object.assign(new Error(`${current.logLabel || current.namespace} 데이터 형식이 올바르지 않습니다.`), { status: 422 });
          }
          const pending = memoryOnly.current && memoryOwner.current && serialize(valueRef.current) !== lastSyncedRef.current
            ? { owner: memoryOwner.current, data: valueRef.current } : undefined;
          const restored = storageClient.restoreLinkedAccountState(current.namespace, user.id,
            { ...current.storage, write: persistLocal }, remoteState ? normalize(payload as T) : undefined, pending);
          const remote = normalize(restored);
          memoryOnly.current = false;
          valueRef.current = remote;
          setValueState(remote);
          if (readStorageItem(dirtyKey) !== '1') {
            finishBootstrap(remote);
            current.onExternalStateApplied?.('remote');
            return;
          }
        }
        storageClient.markOwner(current.namespace, user.id);
        const storedLocal = memoryOnly.current ? valueRef.current : normalize(current.storage.read());
        const local = serialize(storedLocal) === serialize(valueRef.current)
          ? storedLocal
          : writeLocal(storedLocal, true);
        if (!remoteState) {
          await upload(local);
          return;
        }
        let remotePayload = remoteState.data;
        let remoteInstanceId = null;

        if (remotePayload && typeof remotePayload === 'object' && (remotePayload as any).__wrapped) {
          remoteInstanceId = (remotePayload as any).instanceId;
          remotePayload = (remotePayload as any).payload;
        }

        if (current.validate && !current.validate(remotePayload)) {
          throw Object.assign(new Error(`${current.logLabel || current.namespace} 데이터 형식이 올바르지 않습니다.`), { status: 422 });
        }
        const remote = normalize(remotePayload as T);
        const localSerialized = serialize(local);
        const remoteSerialized = serialize(remote);
        const dirty = readStorageItem(dirtyKey) === '1' || (memoryOnly.current && localSerialized !== lastSyncedRef.current);

        if (advanced && dirty && localSerialized !== remoteSerialized
          && (current.isConflict ? current.isConflict(local, remote, true) : !current.mergeBeforeSync)) {
          awaitingChoice.current = true;
          setConflict({ local, remote });
          setStatus('conflict');
          return;
        }
        if (current.mergeBeforeSync || (advanced && dirty)) {
          const merged = normalize(current.merge(local, remote, { remoteUpdatedAt: remoteState.updatedAt }));
          const mergedSerialized = serialize(merged);
          if (mergedSerialized === remoteSerialized) {
            writeLocal(remote, false);
            removeStorageItem(dirtyKey);
            finishBootstrap(remote);
          } else {
            writeLocal(merged, true);
            await upload(merged);
          }
          if (mergedSerialized !== localSerialized) current.onExternalStateApplied?.('merge');
          return;
        }

        if (current.isEmpty(remote)) {
          await upload(local);
        } else if (localSerialized === remoteSerialized) {
          removeStorageItem(dirtyKey);
          finishBootstrap(remote);
        } else {
          const instanceId = getLoginInstanceId();
          if (remoteInstanceId === instanceId) {
            if (dirty) {
              await upload(local);
            } else {
              writeLocal(remote, false);
              removeStorageItem(dirtyKey);
              finishBootstrap(remote);
              current.onExternalStateApplied?.('remote');
            }
          } else {
            if (!dirty || current.isEmpty(local)) {
              writeLocal(remote, false);
              removeStorageItem(dirtyKey);
              finishBootstrap(remote);
              current.onExternalStateApplied?.('remote');
            } else {
              if (current.isConflict ? current.isConflict(local, remote, dirty) : (current.hasLocalOnly(local, remote, dirty) || dirty)) {
                awaitingChoice.current = true;
                setConflict({ local, remote });
                setStatus('conflict');
              } else if (dirty || current.hasLocalOnly(local, remote, dirty)) {
                const merged = current.merge(local, remote);
                writeLocal(merged, false);
                await upload(merged);
                current.onExternalStateApplied?.('merge');
              } else {
                writeLocal(remote, false);
                removeStorageItem(dirtyKey);
                finishBootstrap(remote);
                current.onExternalStateApplied?.('remote');
              }
            }
          }
        }
      } catch (error) {
        if (cancelled || externalSaveVersionRef.current !== externalVersion) return;
        console.warn(`${current.logLabel || current.namespace} 계정 동기화 실패:`, error);
        scheduleRetry(error, 'load');
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
      syncReadyRef.current = false;
    };
  }, [
    dirtyKey,
    finishBootstrap,
    normalize,
    options.enabled,
    options.namespace,
    loading,
    persistLocal,
    scope,
    scheduleRetry,
    retryEpoch,
    serialize,
    storageClient,
    upload,
    user,
    writeLocal,
  ]);

  useEffect(() => {
    const current = optionsRef.current;
    if (
      current.enabled === false
      || !user
      || !syncReadyRef.current
      || !storageClient.configured
    ) return undefined;
    const serialized = serialize(value);
    if (serialized === lastSyncedRef.current) return undefined;
    const timer = window.setTimeout(() => {
      if (saveTimerRef.current === timer) saveTimerRef.current = undefined;
      if (!syncReadyRef.current || blockedSave.current) return;
      const latest = valueRef.current;
      if (serialize(latest) === lastSyncedRef.current) return;
      // Serialize PUTs so older snapshots cannot finish after newer ones.
      void upload(latest)
        .catch((error) => {
          console.warn(`${current.logLabel || current.namespace} 계정 저장 실패:`, error);
          scheduleRetry(error, 'save');
        });
    }, current.saveDelayMs ?? 3_000);
    saveTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (saveTimerRef.current === timer) saveTimerRef.current = undefined;
    };
  }, [
    dirtyKey,
    normalize,
    options.enabled,
    options.namespace,
    serialize,
    storageClient,
    syncEpoch,
    scheduleRetry,
    upload,
    user,
    value,
  ]);

  useEffect(() => {
    const current = optionsRef.current;
    if (
      !current.flushOnHide
      || current.enabled === false
      || !user
      || !storageClient.configured
    ) return undefined;

    const flushPendingState = () => {
      if (
        document.visibilityState !== 'hidden'
        || !syncReadyRef.current
        || readStorageItem(dirtyKey) !== '1'
      ) return;
      if (saveTimerRef.current !== undefined) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = undefined;
      }
      const latest = valueRef.current;
      if (serialize(latest) === lastSyncedRef.current) return;
      void upload(latest).catch((error) => {
        console.warn(`${current.logLabel || current.namespace} 계정 저장 실패:`, error);
        scheduleRetry(error, 'save');
      });
    };

    document.addEventListener('visibilitychange', flushPendingState);
    return () => document.removeEventListener('visibilitychange', flushPendingState);
  }, [
    dirtyKey,
    options.enabled,
    options.flushOnHide,
    scheduleRetry,
    serialize,
    storageClient,
    upload,
    user,
  ]);

  useEffect(() => {
    const current = optionsRef.current;
    if (
      !current.refreshOnFocus
      || current.enabled === false
      || !user
      || !storageClient.configured
    ) return undefined;

    let refreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (document.visibilityState === 'hidden' || awaitingChoice.current || retryKind.current === 'save') return;
      if (
        Date.now() - lastRemoteAttemptAtRef.current
        < (current.refreshMinIntervalMs ?? 1_000)
      ) return;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        // Fetch before saving: uploading a long-idle tab's snapshot first would
        // overwrite changes made on other devices in the meantime. The bootstrap
        // merges or asks about local changes against the latest account state.
        if (readStorageItem(dirtyKey) === '1' && !syncReadyRef.current) return;
        if (saveTimerRef.current !== undefined) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = undefined;
        }
        setRetryEpoch((epoch) => epoch + 1);
      }, current.refreshDelayMs ?? 750);
    };

    window.addEventListener('focus', scheduleRefresh);
    document.addEventListener('visibilitychange', scheduleRefresh);
    return () => {
      window.removeEventListener('focus', scheduleRefresh);
      document.removeEventListener('visibilitychange', scheduleRefresh);
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
    };
  }, [
    dirtyKey,
    options.enabled,
    options.refreshDelayMs,
    options.refreshMinIntervalMs,
    options.refreshOnFocus,
    storageClient,
    upload,
    user,
  ]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (writingLocal.current || memoryOnly.current || !event.key || !optionsRef.current.storage.keys.includes(event.key)) return;
      if (user && storageClient.needsLinkedAccountRestore(optionsRef.current.namespace, user.id)) return;
      const next = optionsRef.current.storage.read();
      if (serialize(next) === serialize(valueRef.current)) return;
      writeLocal(next, true);
      setConflict(current => current ? { ...current, local: next } : current);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [writeLocal, user, storageClient, serialize]);

  useEffect(() => {
    const pollMs = optionsRef.current.localPollMs;
    if (options.enabled === false) return;
    const check = () => {
      if (document.visibilityState === 'hidden' || writingLocal.current || memoryOnly.current) return;
      if (user && storageClient.needsLinkedAccountRestore(optionsRef.current.namespace, user.id)) return;
      const next = normalize(optionsRef.current.storage.read());
      if (serialize(next) === serialize(valueRef.current)) return;
      writeLocal(next, true);
      setConflict(current => current ? { ...current, local: next } : current);
    };
    let timer: number | undefined;
    const visibility = () => {
      window.clearInterval(timer);
      if (document.visibilityState === 'hidden') return;
      check();
      if (pollMs && pollMs >= 250) timer = window.setInterval(check, pollMs);
    };
    if (pollMs && pollMs >= 250 && document.visibilityState !== 'hidden') timer = window.setInterval(check, pollMs);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', visibility); };
  }, [normalize, options.enabled, options.localPollMs, serialize, storageClient, user, writeLocal]);

  const resolveConflict = useCallback(async (choice: AccountStateConflictChoice) => {
    if (!conflict || !user || status === 'saving') return;
    awaitingChoice.current = false;
    setConflict(null);
    try {
      if (choice === 'remote') {
        writeLocal(conflict.remote, false);
        removeStorageItem(dirtyKey);
        finishBootstrap(conflict.remote);
        optionsRef.current.onExternalStateApplied?.('remote');
      } else {
        const next = choice === 'merge'
          ? normalize(optionsRef.current.merge(conflict.local, conflict.remote))
          : conflict.local;
        // Keep the choice marked as unsynced until the upload succeeds, so a
        // failed save is retried instead of asking the same question again.
        writeLocal(next, true);
        await upload(next);
        if (choice === 'merge') optionsRef.current.onExternalStateApplied?.('merge');
      }
    } catch (error) {
      console.warn(`${optionsRef.current.logLabel || optionsRef.current.namespace} 충돌 처리 실패:`, error);
      // The chosen data is already applied locally. Leaving the dialog open would
      // only repeat the same failing save on every click.
      scheduleRetry(error, 'load');
    }
  }, [conflict, dirtyKey, finishBootstrap, normalize, status, upload, user, writeLocal, scheduleRetry]);

  useEffect(() => () => { externalSaveVersionRef.current++; }, [scope]);
  const retrySync = useCallback(() => {
    window.clearTimeout(conflictRetryTimerRef.current);
    retryKind.current = null;
    retryCount.current = 0;
    setRetryEpoch(epoch => epoch + 1);
  }, []);

  return { value, setValue, acceptExternalSave, conflict, resolveConflict, retrySync, status };
}

type AuthMode = 'login' | 'register' | 'recover' | 'change';

function renderAuthOverlay(children: ReactElement) {
  if (typeof document === 'undefined') return children;
  return createPortal(children, document.body) as unknown as ReactElement;
}

export function AuthModal({
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: {
  initialMode?: AuthMode;
  onClose: () => void;
  onAuthenticated?: (account?: AuthUser) => void;
}) {
  const { user, login, register, recoverPassword, changePassword, googleClientId, prepareGoogle, authenticateGoogle } = useAuth();
  const { showInviteCode, locale, text } = useLoginUiOptions();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showLegal, setShowLegal] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const isRegistration = mode === 'register';
  const authDialogRef = useModalAccessibility({
    isOpen: true,
    onClose: mode === 'change' ? undefined : onClose,
  });
  const legalDialogRef = useModalAccessibility({
    isOpen: showLegal,
    onClose: () => setShowLegal(false),
  });

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setNotice('');
    setPassword('');
    setPasswordConfirm('');
    setTermsAccepted(false);
  };

  const handleGoogleCredential = async (credential: string) => {
    const result = await authenticateGoogle({ action: 'login', credential, termsAccepted: true });
    if (result.user) {
      onAuthenticated?.(result.user);
      if (!onAuthenticated) onClose();
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if ((mode === 'register' || mode === 'change') && password !== passwordConfirm) {
      setError(text.passwordMismatchError);
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const result = await login(identifier, password);
        if (result.user?.mustChangePassword) {
          setMode('change');
          setPassword('');
          setPasswordConfirm('');
          setNotice(text.tempPasswordNotice);
          return;
        }
        onAuthenticated?.();
        if (!onAuthenticated) onClose();
      } else if (mode === 'recover') {
        setNotice((await recoverPassword(identifier)).message);
      } else if (mode === 'change') {
        await changePassword(password);
        onAuthenticated?.();
        if (!onAuthenticated) onClose();
      } else {
        const result = await register({
          username,
          email: email.trim() || undefined,
          password,
          inviteCode: showInviteCode ? inviteCode.trim() || undefined : undefined,
        });
        if (result.status === 'active') {
          onAuthenticated?.();
          if (!onAuthenticated) onClose();
        } else {
          setNotice(result.message);
          setPassword('');
          setPasswordConfirm('');
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.genericRequestError);
    } finally {
      setSubmitting(false);
    }
  };

  const title = isRegistration
    ? text.registerTitle
    : mode === 'recover'
      ? text.recoverTitle
      : mode === 'change'
        ? text.changeTitle
        : text.loginTitle;

  return renderAuthOverlay(
    <div className="login-modal-backdrop" data-auth-overlay="true" role="presentation" onMouseDown={mode === 'change' ? undefined : onClose}>
      <section ref={authDialogRef} className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title" tabIndex={-1} onMouseDown={(event) => event.stopPropagation()}>
        {mode !== 'change' && <button className="login-floating-close is-sticky" type="button" onClick={onClose} aria-label={text.close}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>}
        <div className="login-modal-brand" aria-hidden="true">
          <span className="login-modal-brand-letter">S</span>
          <span className="login-modal-brand-badge">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M4 12h16" />
              <path d="M12 4c2.5 2.2 4 5 4 8s-1.5 5.8-4 8c-2.5-2.2-4-5-4-8s1.5-5.8 4-8Z" />
            </svg>
            <span>{text.localeBadge}</span>
          </span>
        </div>
        <h2 id="login-modal-title">{title}</h2>
        <p className="login-modal-description">
          {mode === 'login' && text.loginDescription}
          {mode === 'register' && text.registerDescription}
          {mode === 'recover' && text.recoverDescription}
          {mode === 'change' && text.changeDescription}
        </p>
        {(mode === 'login' || mode === 'register') && (
          <div className="login-mode-tabs" role="tablist" aria-label={text.authTabsLabel}>
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>{text.loginTitle}</button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>{text.registerTitle}</button>
          </div>
        )}
        {googleClientId && (mode === 'login' || mode === 'register') && (
          <div className="login-google-entry">
            <p className="login-modal-description">{text.googleRegisterDescription}</p>
            <p className="login-modal-description">{text.googleConsent} <button type="button" className="login-text-button" onClick={() => setShowLegal(true)}>{text.termsLink}</button></p>
            <GoogleSignInButton clientId={googleClientId} locale={locale}
              prepare={() => prepareGoogle('login')} onCredential={handleGoogleCredential}
              loadingText={text.processing} errorText={text.googleLoadError} retryText={text.googleRetry} />
          </div>
        )}
        <form className="login-form" onSubmit={handleSubmit}>
          {isRegistration && (
            <>
              <label>
                <span>{text.usernameLabel}</span>
                <input id="auth-register-username" name="username" type="text" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required placeholder={text.usernamePlaceholder} />
              </label>
            </>
          )}
          {(mode === 'login' || mode === 'recover') && (
            <label>
              <span>{mode === 'login' ? text.loginIdentifierLabel : text.recoverIdentifierLabel}</span>
              <input id={mode === 'login' ? 'auth-login-username' : 'auth-recovery-username'} name="username" type="text" value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" maxLength={254} required placeholder={mode === 'login' ? text.loginIdentifierPlaceholder : text.recoverIdentifierPlaceholder} />
            </label>
          )}
          {mode !== 'recover' && (
            <label>
              <span>{mode === 'change' ? text.newPasswordLabel : text.passwordLabel}</span>
              <input id={mode === 'login' ? 'auth-login-password' : 'auth-new-password'} name={mode === 'login' ? 'password' : 'new-password'} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={10} maxLength={128} required placeholder={mode === 'login' ? text.passwordPlaceholder : text.newPasswordPlaceholder} />
            </label>
          )}
          {(mode === 'register' || mode === 'change') && (
            <label>
              <span>{mode === 'change' ? text.newPasswordConfirmLabel : text.passwordConfirmLabel}</span>
              <input id="auth-new-password-confirmation" name="new-password-confirmation" type="password" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} autoComplete="new-password" minLength={10} maxLength={128} required placeholder={text.passwordConfirmPlaceholder} />
            </label>
          )}
          {isRegistration && showInviteCode && (
            <label>
              <span>{text.inviteCodeLabel} <small>{text.optionalShort}</small></span>
              <input id="auth-register-invite-code" name="invite-code" type="text" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="off" maxLength={80} placeholder={text.inviteCodePlaceholder} />
            </label>
          )}
          {mode === 'register' && (
            <label className="login-field-optional">
              <span>{text.emailLabel} <small>{text.emailOptionalHint}</small></span>
              <input id="auth-register-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} placeholder="name@example.com" />
            </label>
          )}
          {isRegistration && (
            <label className="login-checkbox-field">
              <input type="checkbox" required checked={termsAccepted} onChange={event => setTermsAccepted(event.target.checked)} />
              <span>
                {locale === 'en' && text.termsAgreement}
                <button type="button" className="login-text-button" onClick={() => setShowLegal(true)} style={{ padding: 0, textDecoration: 'underline', color: 'inherit' }}>{text.termsLink}</button>
                {locale !== 'en' && text.termsAgreement}
              </span>
            </label>
          )}
          {error && <p className="login-message error" role="alert">{error}</p>}
          {notice && <p className="login-message notice" role="status">{notice}</p>}
          <button className="login-submit" type="submit" disabled={submitting}>
            {submitting ? text.processing : mode === 'login' ? text.loginAction : isRegistration ? text.registerAction : mode === 'recover' ? text.recoverAction : text.changePasswordAction}
          </button>
          {mode === 'login' && <button className="login-text-button" type="button" onClick={() => switchMode('recover')}>{text.forgotPassword}</button>}
          {mode === 'recover' && <button className="login-text-button" type="button" onClick={() => switchMode('login')}>{text.backToLogin}</button>}
        </form>
        {mode === 'change' && user && <p className="login-change-account">{user.username} {text.accountNoun}</p>}
      </section>
      {showLegal && (
        <div className="login-conflict-backdrop" style={{ zIndex: 9999 }} onMouseDown={(e) => { e.stopPropagation(); setShowLegal(false); }}>
          <div ref={legalDialogRef} className="login-modal login-legal-modal" role="dialog" aria-modal="true" aria-labelledby="login-legal-title" tabIndex={-1} onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: '600px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px', borderBottom: '1px solid var(--login-border, #eee)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 id="login-legal-title" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--login-text-primary, #111)' }}>{text.termsLink}</h3>
              <button type="button" className="login-floating-close" onClick={() => setShowLegal(false)} aria-label={text.close} style={{ position: 'static' }}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
            </div>
            <iframe src={`/legal_${locale}.html`} style={{ flex: 1, border: 'none', width: '100%', backgroundColor: 'var(--login-bg, #fff)' }} title="Legal terms" />
          </div>
        </div>
      )}
    </div>,
  );
}

function GoogleAccountSettings() {
  const { user, googleClientId, prepareGoogle, authenticateGoogle, unlinkGoogle, googleAccountAction, downloadGoogleBackup } = useAuth();
  const { locale, text } = useLoginUiOptions();
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [existingPassword, setExistingPassword] = useState('');
  const [confirmExisting, setConfirmExisting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [dialog, setDialog] = useState<'setup' | 'existing' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const closeDialog = () => {
    setDialog(null); setUsername(''); setIdentifier(''); setConfirmExisting(false);
    setNewPassword(''); setConfirmation(''); setExistingPassword(''); setError(''); setNotice('');
  };
  const dialogRef = useModalAccessibility({ isOpen: Boolean(dialog), onClose: closeDialog });
  if (!googleClientId || !user) return null;
  const run = async (operation: () => Promise<AuthResult | void>, onSuccess?: () => void) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await operation();
      onSuccess?.();
      if (result) setNotice(result.message);
      setPassword(''); setNewPassword(''); setConfirmation(''); setExistingPassword('');
    } catch (caught) { setError(caught instanceof Error ? caught.message : text.genericRequestError); }
    finally { setBusy(false); }
  };
  const handlePassword = async () => {
    if (newPassword !== confirmation) throw new Error(text.passwordMismatchError);
    return googleAccountAction('password', { newPassword });
  };
  const canSetPassword = user.hasPassword === false && user.googleLinked;
  const setupTitle = canSetPassword ? text.googleSetup : text.googleRename;
  const openDialog = (next: 'setup' | 'existing') => {
    setNotice(''); setError(''); setDialog(next);
  };
  const messages = <>
    {notice && <p className="login-message notice" role="status">{notice}</p>}
    {error && <p className="login-message error" role="alert">{error}</p>}
  </>;
  return (
    <section className="login-google-settings" aria-label={text.googleTitle}>
      <h3>{text.googleTitle}</h3>
      {user.googleLinked && <p className="login-message notice">{text.googleLinked}</p>}
      {(user.canChangeUsername || canSetPassword) && <div className="login-google-actions">
        <button type="button" className="login-submit" aria-haspopup="dialog" onClick={() => openDialog('setup')}>{setupTitle}</button>
        {canSetPassword && user.googleCreated && <button type="button" className="login-submit" aria-haspopup="dialog" onClick={() => openDialog('existing')}>{text.googleExisting}</button>}
      </div>}
      {!user.googleLinked && !user.canLinkGoogle && <>
        <button type="button" className="login-google-link" onClick={() => setShowPassword(true)} aria-expanded={showPassword} aria-controls="google-link-password"><img src={googleLogo} width="20" height="20" alt="" /><span>{text.googleLinkButton}</span></button>
        {showPassword && <form id="google-link-password" className="login-form" onSubmit={event => { event.preventDefault(); void run(() => googleAccountAction('verify-password', { currentPassword: password })); }}>
          <p className="login-modal-description" role="status">{text.googleLinkDescription}</p>
          <label><span>{text.passwordLabel}</span><input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={128} required /></label>
          <button type="submit" className="login-submit" disabled={busy || !password}>{text.googleVerifyPassword}</button>
        </form>}
      </>}
      {!user.googleLinked && user.canLinkGoogle && <>
        <p className="login-message notice">{text.googleVerifiedSession}</p>
        <GoogleSignInButton clientId={googleClientId} locale={locale}
          prepare={() => prepareGoogle('link')} onCredential={async credential => { const result = await authenticateGoogle({ action: 'link', credential }); setNotice(result.message); }}
          loadingText={text.processing} errorText={text.googleLoadError} retryText={text.googleRetry} />
      </>}
      {user.googleLinked && user.hasPassword !== false && <form className="login-form" onSubmit={event => { event.preventDefault(); void run(() => unlinkGoogle(password)); }}>
        <label><span>{text.passwordLabel}</span><input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={128} required /></label>
        <button type="submit" className="login-text-button" disabled={busy || !password}>{text.googleUnlink}</button>
      </form>}
      {user.hasGoogleBackup && <button type="button" className="login-text-button" disabled={busy} onClick={() => void run(downloadGoogleBackup)}>{text.googleBackup}</button>}
      {!dialog && messages}
      {dialog && renderAuthOverlay(
        <div className="login-conflict-backdrop" data-auth-overlay="true" role="presentation" onMouseDown={event => { event.stopPropagation(); closeDialog(); }}>
          <section ref={dialogRef} className="login-modal login-google-dialog" role="dialog" aria-modal="true" aria-labelledby="google-settings-title" tabIndex={-1} onMouseDown={event => event.stopPropagation()}>
            <button className="login-floating-close is-sticky" type="button" onClick={closeDialog} aria-label={text.close}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
            <h2 id="google-settings-title">{dialog === 'setup' ? setupTitle : text.googleExisting}</h2>
            {dialog === 'setup' ? <>
              {user.canChangeUsername && <form className="login-form" onSubmit={event => { event.preventDefault(); void run(() => googleAccountAction('username', { username })); }}>
                <p className="login-modal-description">{text.googleUsernameHint}</p>
                <label><span>{text.usernameLabel}</span><input value={username} onChange={event => setUsername(event.target.value)} placeholder={user.username} autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required /></label>
                <button type="submit" className="login-submit" disabled={busy || !username}>{text.googleRename}</button>
              </form>}
              {!user.canChangeUsername && <label className="login-google-current-username"><span>{text.usernameLabel}</span><strong>{user.username}</strong></label>}
              {canSetPassword && <>
                <h3>{text.googleSetPassword}</h3>
                <p className="login-modal-description">{text.googlePasswordHint}</p>
                <form className="login-form" onSubmit={event => { event.preventDefault(); void run(handlePassword, closeDialog); }}>
                  <label><span>{text.newPasswordLabel}</span><input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={10} maxLength={128} required /></label>
                  <label><span>{text.newPasswordConfirmLabel}</span><input type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} minLength={10} maxLength={128} required /></label>
                  {user.googleSessionVerified && <button className="login-submit" type="submit" disabled={busy}>{text.googleSetPassword}</button>}
                </form>
                {!user.googleSessionVerified && newPassword.length >= 10 && newPassword === confirmation && <GoogleSignInButton clientId={googleClientId} locale={locale}
                  prepare={() => prepareGoogle('set-password')} onCredential={async credential => { await run(() => authenticateGoogle({ action: 'set-password', credential, newPassword }), closeDialog); }}
                  loadingText={text.processing} errorText={text.googleLoadError} retryText={text.googleRetry} />}
              </>}
            </> : <>
              <form className="login-form" onSubmit={event => { event.preventDefault(); void run(() => googleAccountAction('link-existing', { identifier, password: existingPassword, confirm: confirmExisting })); }}>
                <p className="login-modal-description">{text.googleExistingHint}</p>
                <label><span>{text.loginIdentifierLabel}</span><input autoComplete="username" value={identifier} onChange={event => setIdentifier(event.target.value)} maxLength={254} required /></label>
                <label><span>{text.passwordLabel}</span><input type="password" autoComplete="current-password" value={existingPassword} onChange={event => setExistingPassword(event.target.value)} maxLength={128} required /></label>
                <label className="login-checkbox-field"><input type="checkbox" checked={confirmExisting} onChange={event => setConfirmExisting(event.target.checked)} required /><span>{text.googleExistingConfirm}</span></label>
                <button className="login-submit" type="submit" disabled={busy || !confirmExisting || !user.googleSessionVerified}>{text.googleExisting}</button>
                {!user.googleSessionVerified && <p className="login-message notice">{text.googleRetry}</p>}
              </form>
            </>}
            {messages}
          </section>
        </div>
      )}
    </section>
  );
}

export function ProfileModal({
  onClose,
  autoSavePreference,
}: {
  onClose: () => void;
  autoSavePreference?: AutoSavePreferenceControl;
}) {
  const { user, updateProfile, deleteAccount } = useAuth();
  const { showInviteCode, text } = useLoginUiOptions();
  const [email, setEmail] = useState(user?.email || '');
  const [inviteCode, setInviteCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => { setEmail(user?.email || ''); setCurrentPassword(''); }, [user?.id, user?.email]);
  const profileDialogRef = useModalAccessibility({ isOpen: Boolean(user), onClose });
  if (!user) return null;
  // Google-only accounts have no password; the server accepts their Google-verified session instead.
  const passwordless = user.hasPassword === false;
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (isDeleting) {
        await deleteAccount(passwordless ? '' : deletePassword);
        onClose();
        return;
      }
      const result = await updateProfile({
        email: email.trim() || undefined,
        inviteCode: showInviteCode ? inviteCode.trim() || undefined : undefined,
        currentPassword: email.trim().toLowerCase() !== (user.email || '').toLowerCase()
          ? currentPassword
          : undefined,
      });
      setNotice(result.message);
      setInviteCode('');
      setCurrentPassword('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : text.profileSaveError);
    } finally {
      setSubmitting(false);
    }
  };
  return renderAuthOverlay(
    <div className="login-modal-backdrop" data-auth-overlay="true" role="presentation" onMouseDown={onClose}>
      <section ref={profileDialogRef} className="login-modal login-profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" tabIndex={-1} onMouseDown={(event) => event.stopPropagation()}>
        <button className="login-floating-close is-sticky" type="button" onClick={onClose} aria-label={text.close}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
        <h2 id="profile-modal-title">{isDeleting ? text.deleteAccountTitle : text.profileTitle}</h2>
        <p className="login-modal-description">{isDeleting ? (passwordless ? text.deleteAccountGoogleDescription : text.deleteAccountDescription) : (user.googleCreated && user.hasPassword === false ? text.googleSetupHint : showInviteCode ? text.profileDescriptionWithInvite : text.profileDescriptionEmailOnly)}</p>
        {!isDeleting && <GoogleAccountSettings key={user.id} />}
        <form className="login-form" onSubmit={handleSubmit}>
          {isDeleting ? (
            <>
              {!passwordless && <label>
                <span>{text.passwordLabel}</span>
                <input id="profile-delete-password" name="password" type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} autoComplete="current-password" minLength={1} maxLength={128} required placeholder={text.passwordPlaceholder} />
              </label>}
              {error && <p className="login-message error" role="alert">{error}</p>}
              <button className="login-submit danger" type="submit" disabled={submitting}>{submitting ? text.processing : text.deleteAccountConfirm}</button>
              <button className="login-text-button" type="button" disabled={submitting} onClick={() => { setIsDeleting(false); setError(''); }}>{text.close}</button>
            </>
          ) : (
            <>
              <label><span>{text.usernameLabel}</span><input id="profile-username" name="username" type="text" value={user.username} autoComplete="username" disabled /></label>
              {showInviteCode && (user.canAccessModeling ? (
                <p className="login-message notice">{text.inviteCodeRegistered}</p>
              ) : (
                <label>
                  <span>{text.inviteCodeLabel} <small>{text.optionalShort}</small></span>
                  <input id="profile-invite-code" name="invite-code" type="text" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="off" maxLength={80} placeholder={text.inviteCodePlaceholder} />
                </label>
              ))}
              <label className="login-field-optional">
                <span>{text.emailLabel} <small>{text.emailOptionalHint}</small></span>
                <input id="profile-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} placeholder="name@example.com" disabled={user.hasPassword === false} />
              </label>
              {email.trim().toLowerCase() !== (user.email || '').toLowerCase() && (
                <label>
                  <span>{text.passwordLabel}</span>
                  <input id="profile-current-password" name="password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" minLength={1} maxLength={128} required placeholder={text.passwordPlaceholder} />
                </label>
              )}
              {error && <p className="login-message error" role="alert">{error}</p>}
              {notice && <p className="login-message notice" role="status">{notice}</p>}
              <button className="login-submit" type="submit" disabled={submitting}>{submitting ? text.saving : text.saveAction}</button>
              <button className="login-text-button danger" type="button" disabled={submitting} onClick={() => { setIsDeleting(true); setError(''); setNotice(''); }}>{text.deleteAccountAction}</button>
            </>
          )}
        </form>
      </section>
    </div>,
  );
}

export function AccountPanel({
  onLogout,
  autoSavePreference,
  beforeActions,
}: {
  onLogout?: () => void;
  autoSavePreference?: AutoSavePreferenceControl;
  beforeActions?: ReactNode;
} = {}) {
  const { user, loading, logout } = useAuth();
  const { text } = useLoginUiOptions();
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      onLogout?.();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : text.genericRequestError);
    }
  };
  return (
    <>
      {loading ? (
        <div className="login-account-muted">{text.loading}</div>
      ) : user ? (
        <>
          <div className="login-account-identity">
            <div className="login-profile">
              <span className="login-avatar">{user.username.slice(0, 1).toUpperCase()}</span>
              <span><strong>{user.username}</strong>{user.email && <small>{user.email}</small>}</span>
            </div>
            {autoSavePreference && (
              <label className="login-checkbox-field" style={{ margin: '20px 0 16px 0', width: '100%', justifyContent: 'flex-start', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={autoSavePreference.enabled}
                  disabled={autoSavePreference.disabled}
                  onChange={(event) => autoSavePreference.onChange(event.target.checked)}
                />
                <span>
                  <strong>{text.autoSaveLabel}</strong>
                </span>
              </label>
            )}
          </div>
          {beforeActions}
          {logoutError && <p role="alert" className="login-message error">{logoutError}</p>}
          <div className="login-account-actions">
            <button type="button" className="login-account-action" onClick={() => setProfileOpen(true)}>{text.editProfile}</button>
            <button type="button" className="login-account-action danger" onClick={handleLogout}>{text.logout}</button>
          </div>
        </>
      ) : (
        <>
          <p className="login-account-copy">{text.accountCopy}</p>
          <button type="button" className="login-account-button" onClick={() => setAuthOpen(true)}>{text.authButton}</button>
          {beforeActions}
        </>
      )}
      {(authOpen || Boolean(user?.mustChangePassword)) && (
        <AuthModal
          initialMode={user?.mustChangePassword ? 'change' : 'login'}
          onClose={() => {
            if (!user?.mustChangePassword) setAuthOpen(false);
          }}
          onAuthenticated={(account) => {
            setAuthOpen(false);
            if (account?.googleCreated && account.canChangeUsername && account.hasPassword === false) setProfileOpen(true);
          }}
        />
      )}
      {profileOpen && (
        <ProfileModal
          onClose={() => setProfileOpen(false)}
          autoSavePreference={autoSavePreference}
        />
      )}
    </>
  );
}

export function AccountStateConflictDialog({
  open,
  title,
  localSummary,
  remoteSummary,
  busy = false,
  mergeHint,
  onChoose,
}: {
  open: boolean;
  title: string;
  localSummary: string;
  remoteSummary: string;
  busy?: boolean;
  mergeHint?: string;
  onChoose: (choice: AccountStateConflictChoice) => void;
}) {
  const { text } = useLoginUiOptions();
  const [confirmChoice, setConfirmChoice] = useState<AccountStateConflictChoice | null>(null);
  const conflictDialogRef = useModalAccessibility({ isOpen: open });

  useEffect(() => {
    if (!open) setConfirmChoice(null);
  }, [open]);

  if (!open) return null;

  const handleConfirm = () => {
    if (confirmChoice) {
      onChoose(confirmChoice);
      setConfirmChoice(null);
    }
  };

  const renderWarningText = (raw: string) => {
    let elements: React.ReactNode[] = [raw];
    const highlight = (phrase: string) => {
      elements = elements.flatMap((el, idx) => {
        if (typeof el !== 'string') return [el];
        const split = el.split(phrase);
        const result: React.ReactNode[] = [];
        for (let i = 0; i < split.length; i++) {
          result.push(split[i]);
          if (i < split.length - 1) {
            result.push(<strong key={`${idx}-${i}-${phrase}`} style={{ color: 'var(--login-error, #d32f2f)' }}>{phrase}</strong>);
          }
        }
        return result;
      });
    };
    
    highlight('로컬 데이터');
    highlight('클라우드 데이터');
    highlight('ローカルデータ');
    highlight('クラウドデータ');
    highlight('local data');
    highlight('cloud data');
    return elements;
  };

  if (confirmChoice) {
    const isRemote = confirmChoice === 'remote';
    const warningText = isRemote ? text.conflictOverwriteWarningRemote : text.conflictOverwriteWarningLocal;
    return renderAuthOverlay(
      <div ref={conflictDialogRef} className="login-conflict-backdrop" data-auth-overlay="true" role="dialog" aria-modal="true" aria-label={text.deleteAccountConfirm || 'Confirm Overwrite'} tabIndex={-1}>
        <div className="login-conflict-dialog" style={{ maxWidth: '400px' }}>
          <h3 style={{ color: 'var(--login-error, #d32f2f)', marginTop: 0 }}>{text.deleteAccountConfirm || 'Confirm Overwrite'}</h3>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
            {renderWarningText(warningText)}
          </p>
          <div className="login-conflict-actions" style={{ marginTop: '1.5rem', display: 'flex', gap: '8px' }}>
            <button type="button" disabled={busy} onClick={() => setConfirmChoice(null)} style={{ flex: 1 }}>{text.close || 'Cancel'}</button>
            <button type="button" className="danger" disabled={busy} onClick={handleConfirm} style={{ flex: 1, backgroundColor: 'var(--login-error, #d32f2f)', color: '#fff', border: 'none' }}>
              {isRemote ? text.conflictUseRemote : text.conflictUploadLocal}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return renderAuthOverlay(
    <div ref={conflictDialogRef} className="login-conflict-backdrop" data-auth-overlay="true" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className="login-conflict-dialog">
        <h3>{title}</h3>
        <p>{text.conflictMessage}</p>
        <div className="login-conflict-summary">
          <div><strong>{text.conflictLocal}</strong>{localSummary}</div>
          <div><strong>{text.conflictRemote}</strong>{remoteSummary}</div>
        </div>
        {mergeHint && <p className="login-conflict-hint">{mergeHint}</p>}
        <div className="login-conflict-actions">
          <button type="button" className="primary" disabled={busy} onClick={() => onChoose('merge')}>{busy ? text.processing : text.conflictMerge}</button>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" disabled={busy} onClick={() => setConfirmChoice('remote')} style={{ flex: 1 }}>{text.conflictUseRemote}</button>
            <button type="button" disabled={busy} onClick={() => setConfirmChoice('local')} style={{ flex: 1 }}>{text.conflictUploadLocal}</button>
          </div>
        </div>
      </div>
    </div>,
  );
}
