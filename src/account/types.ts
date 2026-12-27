/** What people see about their own account. */
export interface AccountView {
  email: string;
  isEmailChecked: boolean;
  /** When the recovery code that works now was made. */
  codeMadeOn?: Date;
}

export const PASSWORD_LENGTH = { least: 10, most: 128 };
