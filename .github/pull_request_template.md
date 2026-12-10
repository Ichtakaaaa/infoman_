
## Description
Briefly describe the changes made.

## Changes Made
- - **S1-TST-01:** 
Register Account, - User can register an account but an duplicate email is reject.
Sign-In to Dashboard (aka Login) - Valid credentials will go directly to homepage/dashboard. Wrong Email o Password will cannot sign-in
Reset Password - A reset link or token is sent through email, and only works once. As expired or already-used token is reject.
Add, edit, block/unblock, approve - Each action works for user who have the right. A blocked user cannot sign in and unblocked user can again. Making a user lets it sign-in after superadmin o admin unblocks
Permission Matrix (Superadmin/Admin/User) - Each role can do only what the matrix allows. But restricted pages and actions are denied.
- **S1-TST-02:** Log-in, log-out, and set password work as expected.
- **S1-TST-03:** User management features work for admin and superadmin. No issues found, but some improvements are needed later.
- **S1-TST-04:** Roles work correctly for superadmin, admin, and user. The user role is limited to its allowed actions, which protects the database from misuse.
- **S1-TST-05:** After logging in, the user goes directly to the homepage (smoke test passed).
- **S1-TST-06:** In review (bug reports and fix verification).
## Testing
- Ran manual test cases for register, login, logout, and set/reset password.
- Tested user management (add, edit, block/unblock, approve) as admin and superadmin.
- Tested the permission matrix by trying each right as superadmin, admin, and user, including opening restricted pages directly by URL.
- Ran the automated smoke test (login, then main page).
- Checked results in the database where needed (for example, `audit_log` entries).
- Bugs found: none / see [link to bug report] (choose one)

## Checklist
- [✅] Code has been tested.
- [✅] Changes have been reviewed.
- [ ] Documentation has been updated if necessary.
