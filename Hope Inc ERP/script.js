// Hope, Inc. ERP: all page scripts in one file (now connected to Supabase).
// Each section only runs on the page that has its elements, so every page can load this file.
// Every page that loads this file must load the Supabase library BEFORE it:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
//   <script src="script.js"></script>

/* =====================================================
   SUPABASE SETUP
   The anon key is safe to put in front-end code ONLY because Row Level Security
   is enabled (see schema.sql). NEVER put the "service_role" key here.
   ===================================================== */
const SUPABASE_URL      = 'https://vceussuwlpxuvrbnqrro.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_x4Wrvw39FeftreMD9H_3ww_22L08Rn9';   // Dashboard > Project Settings > API > anon / public

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const LOGIN_PAGE = 'Start-Up%20Page.html';

// Every right an admin can give to a "user". Stored on the person's profile as a list like
// ['customers', 'customers.add', ...]: the module name means "can open this module", and the
// 'module.action' entries are the specific things they may do inside it.
const RIGHTS_CATALOG = [
  { key: 'customers', label: 'Customer Management', items: [
    ['add', 'Add Customer'], ['edit', 'Edit Customer'], ['delete', 'Delete Customer'] ] },
  { key: 'products', label: 'Product Management', items: [
    ['add', 'Add Product'], ['edit', 'Edit Product'], ['delete', 'Delete Product'],
    ['price.add', 'Add Price'], ['price.edit', 'Edit Price'], ['price.delete', 'Delete Price'] ] },
  { key: 'hr', label: 'Human Resources', items: [
    ['job.add', 'Add Job'], ['job.edit', 'Edit Job'], ['job.delete', 'Delete Job'],
    ['dept.add', 'Add Department'], ['dept.edit', 'Edit Department'], ['dept.delete', 'Delete Department'],
    ['employee.add', 'Add Employee'], ['employee.edit', 'Edit Employee'], ['employee.delete', 'Delete Employee'],
    ['history.view', 'View Job History'], ['history.add', 'Add Job History'],
    ['history.edit', 'Edit Job History'], ['history.delete', 'Delete Job History'] ] },
  { key: 'sales', label: 'Sales', items: [
    ['add', 'Add Sale'], ['edit', 'Edit Sale'], ['delete', 'Delete Sale'],
    ['detail.view', 'View Sale Details'], ['detail.add', 'Add Sale Detail'],
    ['detail.edit', 'Edit Sale Detail'], ['detail.delete', 'Delete Sale Detail'] ] },
  { key: 'reports', label: 'Reports', items: [
    ['top-customers', 'Top Customers'], ['product-master', 'Product Master List'],
    ['top-products', 'Top Products'], ['active-employees', 'Active Employees'],
    ['all-employees', 'All Employees'], ['employee-history', 'Employee Job History'],
    ['top-sales', 'Top Sales'] ] },
];


/* =====================================================
   START-UP PAGE: sign-in pop-up
   ===================================================== */
function initSignIn() {
  const dialog = document.getElementById('signin');
  if (!dialog) return;                         // not on the Start-Up page

  const viewSignin = document.getElementById('view-signin');
  const viewReset  = document.getElementById('view-reset');
  const resetDone  = document.getElementById('reset-done');
  const signinForm = document.getElementById('signin-form');
  const resetForm  = document.getElementById('reset-form');

  // Error box for the sign-in form (created here so no HTML change is needed)
  const signinError = document.createElement('p');
  signinError.className = 'field-error';
  signinError.setAttribute('role', 'alert');
  signinError.hidden = true;
  signinForm.querySelector('button[type="submit"]').before(signinError);

  function showView(name) {
    viewSignin.hidden = name !== 'signin';
    viewReset.hidden  = name !== 'reset';
    resetDone.hidden  = true;
    signinError.hidden = true;
    const first = (name === 'signin' ? viewSignin : viewReset).querySelector('input');
    if (first) first.focus();
  }

  document.getElementById('open-signin').addEventListener('click', () => {
    dialog.showModal();
    showView('signin');
  });

  document.getElementById('show-reset').addEventListener('click', () => showView('reset'));
  document.getElementById('show-signin').addEventListener('click', () => showView('signin'));

  // Close with the X button or by clicking the dark area outside the box (Esc works automatically)
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    signinForm.reset();
    resetForm.reset();
    signinError.hidden = true;
  });

  function showSigninError(message) {
    signinError.textContent = message;
    signinError.hidden = false;
  }

  // Sign in with Supabase, then check the account is approved
  signinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = signinForm.querySelector('button[type="submit"]');
    signinError.hidden = true;
    submit.disabled = true;

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value,
      });
      if (error) {
        showSigninError(error.message === 'Invalid login credentials'
          ? 'Incorrect email or password.'
          : error.message);
        return;
      }

      const { data: profile, error: profileError } = await db
        .from('profiles')
        .select('role, status')
        .eq('id', data.user.id)
        .single();

      if (profileError || !profile) {
        await db.auth.signOut();
        showSigninError('Could not load your account. Please contact an administrator.');
        return;
      }
      if (profile.status === 'pending') {
        await db.auth.signOut();
        showSigninError('Your account is still pending approval by an administrator.');
        return;
      }
      if (profile.status === 'rejected') {
        await db.auth.signOut();
        showSigninError('Your registration was not approved.');
        return;
      }
      if (profile.status === 'blocked') {
        await db.auth.signOut();
        showSigninError('Your account has been blocked. Please contact an administrator.');
        return;
      }
      window.location.href = 'Admin_Homepage.html';
    } finally {
      submit.disabled = false;
    }
  });

  // Send the reset email. The confirmation is shown either way so we never reveal which emails exist.
  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('reset-email').value.trim();
    const redirectTo = new URL('Reset_Password.html', window.location.href).href;

    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) console.error('Reset email error:', error.message);
    resetDone.hidden = false;
  });

  // When someone arrives from an email link (confirm email / account approved), show a clear
  // message and remove the long token from the address bar.
  (async function handleEmailLanding() {
    const hash = window.location.hash;
    if (!/access_token|error_code|error=/.test(hash)) return;

    const params = new URLSearchParams(hash.slice(1));
    const failed = Boolean(params.get('error') || params.get('error_code'));
    let text = '';
    let openSignin = false;

    if (failed) {
      text = 'That email link is invalid or has expired. If you already have an account, just sign in.';
    } else {
      const { data: { session } } = await db.auth.getSession();
      // Invited by an admin and no password yet: send them to choose one
      if (session && session.user.user_metadata && session.user.user_metadata.invited) {
        window.location.replace('Reset_Password.html');
        return;
      }
      let status = null;
      if (session) {
        const { data: profile } = await db.from('profiles').select('status').eq('id', session.user.id).single();
        status = profile ? profile.status : null;
        await db.auth.signOut();                 // the link signs them in; they use their password instead
      }
      if (status === 'approved') {
        text = 'Your account is approved. Sign in to continue.';
        openSignin = true;
      } else if (status === 'pending') {
        text = 'Your email is confirmed. An administrator still needs to approve your account before you can sign in.';
      } else {
        text = 'Your email is confirmed.';
      }
    }

    history.replaceState(null, '', window.location.pathname + window.location.search);

    const note = document.createElement('p');
    note.className = 'signin-note';
    note.setAttribute('role', 'status');
    note.style.cssText = 'max-width:520px;margin:0 auto 16px;padding:10px 14px;border-radius:8px;font-size:15px;text-align:center;' +
      (failed ? 'background:#fdecea;color:#991b1b;' : 'background:#e6f6ec;color:#14532d;');
    note.textContent = text;
    const actions = document.querySelector('.hero .actions');
    if (actions) actions.before(note);

    if (openSignin) {
      viewSignin.querySelector('.signin-sub').textContent = text;
      dialog.showModal();
      showView('signin');
    }
  })();
}


/* =====================================================
   REGISTER PAGE: registration form
   ===================================================== */
function initRegister() {
  const form = document.getElementById('register-form');
  if (!form) return;                           // not on the Register page

  const password     = document.getElementById('reg-password');
  const confirmInput = document.getElementById('reg-confirm');
  const errorBox     = document.getElementById('register-error');
  const card         = document.getElementById('register-card');
  const doneCard     = document.getElementById('register-done');

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  // Clear the error as soon as the person edits either password field
  [password, confirmInput].forEach((input) =>
    input.addEventListener('input', () => { errorBox.hidden = true; })
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (password.value !== confirmInput.value) {
      showError('Passwords do not match.');
      confirmInput.focus();
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    errorBox.hidden = true;

    // The database trigger (schema.sql) creates the profile with status "pending"
    const { error } = await db.auth.signUp({
      email: document.getElementById('reg-email').value.trim(),
      password: password.value,
      options: {
        emailRedirectTo: new URL('Start-Up%20Page.html', window.location.href).href,
        data: {
          first_name: document.getElementById('first-name').value.trim(),
          last_name:  document.getElementById('last-name').value.trim(),
        },
      },
    });

    submit.disabled = false;

    if (error) {
      showError(error.message);
      return;
    }

    // If email confirmation is off, signUp logs the person in. Pending users must not stay signed in.
    await db.auth.signOut();

    card.hidden = true;
    doneCard.hidden = false;
    doneCard.querySelector('a').focus();
  });
}


/* =====================================================
   RESET PASSWORD PAGE: create a new password from the emailed link
   ===================================================== */
async function initNewPassword() {
  const form = document.getElementById('newpw-form');
  if (!form) return;                           // not on the Reset Password page

  const password     = document.getElementById('new-password');
  const confirmInput = document.getElementById('confirm-password');
  const errorBox     = document.getElementById('newpw-error');
  const card         = document.getElementById('newpw-card');
  const doneCard     = document.getElementById('newpw-done');
  const expiredCard  = document.getElementById('newpw-expired');

  function showExpired() {
    card.hidden = true;
    expiredCard.hidden = false;
  }

  // Supabase puts an error in the URL hash if the link is bad or expired.
  // (You can still preview this view with ?status=expired.)
  const hashParams  = new URLSearchParams(window.location.hash.slice(1));
  const queryParams = new URLSearchParams(window.location.search);
  if (queryParams.get('status') === 'expired' || hashParams.get('error')) {
    showExpired();
    return;
  }

  // Opening the emailed link signs the person into a temporary "recovery" session.
  // No session means the link was not used, is invalid, or has expired.
  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    showExpired();
    return;
  }

  // Clear the error as soon as the person edits either field
  [password, confirmInput].forEach((input) =>
    input.addEventListener('input', () => { errorBox.hidden = true; })
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (password.value !== confirmInput.value) {
      errorBox.textContent = 'Passwords do not match.';
      errorBox.hidden = false;
      confirmInput.focus();
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;

    const { error } = await db.auth.updateUser({ password: password.value, data: { invited: false } });

    submit.disabled = false;

    if (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
      return;
    }

    await db.auth.signOut();                   // make them sign in with the new password

    card.hidden = true;
    doneCard.hidden = false;
    doneCard.querySelector('a').focus();
  });
}


/* =====================================================
   ADMIN PAGES: require an approved admin, show their name, handle log out
   NOTE: this only controls what the page shows. Real protection of data
   comes from Row Level Security policies on your tables.
   ===================================================== */
async function initAdmin() {
  if (!document.body.classList.contains('admin')) return;

  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    window.location.replace(LOGIN_PAGE);
    return;
  }

  const { data: profile } = await db
    .from('profiles')
    .select('first_name, last_name, role, status')
    .eq('id', session.user.id)
    .single();

  if (!profile || profile.status !== 'approved') {
    await db.auth.signOut();
    window.location.replace(LOGIN_PAGE);
    return;
  }

  // Only admins and super admins may see User Management. Everyone else goes back to the homepage.
  const isAdminRole = ['admin', 'superadmin'].includes(profile.role);
  if (document.body.classList.contains('users') && !isAdminRole) {
    window.location.replace('Admin_Homepage.html');
    return;
  }
  if (!isAdminRole) {
    document.querySelectorAll('a[href="Admin_UserManagement.html"]').forEach((a) => a.remove());
  }

  const name = profile.first_name || session.user.email;
  const welcome = document.querySelector('.welcome');
  if (welcome) welcome.textContent = `Welcome, ${name}!`;
  const badge = document.querySelector('.role-badge');
  if (badge) badge.textContent = { superadmin: 'SUPER ADMIN', admin: 'ADMIN', user: 'USER' }[profile.role] || 'USER';
  const avatar = document.querySelector('.avatar');
  if (avatar) avatar.textContent = name.charAt(0).toUpperCase();

  const logout = document.querySelector('.logout');
  if (logout) {
    logout.addEventListener('click', async (e) => {
      e.preventDefault();
      await db.auth.signOut();
      window.location.href = LOGIN_PAGE;
    });
  }

  return { id: session.user.id, role: profile.role };
}


/* =====================================================
   USER MANAGEMENT PAGE: list users, approve / reject / block, change rights, edit names
   Only admins can read or change other people's profiles (Row Level Security in schema.sql).
   ===================================================== */
async function initUserManagement(me) {
  const tbody = document.getElementById('users-body');
  if (!tbody) return;                          // not on the User Management page

  const myId    = me.id;
  const isSuper = me.role === 'superadmin';
  const ROLE_LABELS = { superadmin: 'Super Admin', admin: 'Admin', user: 'User' };
  // The database value stays "approved"; people see it as "Active"
  const STATUS_LABELS = { approved: 'Active', pending: 'Pending', blocked: 'Blocked', rejected: 'Rejected' };

  const message      = document.getElementById('users-message');
  const editDlg      = document.getElementById('edit-user');
  const editForm     = document.getElementById('edit-user-form');
  const editError    = document.getElementById('edit-user-error');
  const editRole     = document.getElementById('edit-role');
  const editStatus   = document.getElementById('edit-status');
  const addDlg       = document.getElementById('add-user');
  const addForm      = document.getElementById('add-user-form');
  const addError     = document.getElementById('add-user-error');
  const addRole      = document.getElementById('add-role');
  const rightsDlg    = document.getElementById('rights-user');
  const rightsForm   = document.getElementById('rights-user-form');
  const rightsGroups = document.getElementById('rights-groups');
  const rightsTitle  = document.getElementById('rights-user-title');
  const rightsSub    = document.getElementById('rights-user-sub');
  const rightsError  = document.getElementById('rights-user-error');
  let users = [];
  let invites = [];
  let editingId = null;
  let rightsId = null;

  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  // Who can I manage?
  //  - Super admin: everyone else (and can edit their own name)
  //  - Admin: only people whose role is "user"
  // The database enforces the same rules (schema.sql), so this only decides what to show.
  function canManage(u) {
    if (u.id === myId) return false;
    return isSuper || u.role === 'user';
  }

  function showMessage(text, isError) {
    message.textContent = text;
    message.className = 'users-message' + (isError ? ' is-error' : '');
    message.hidden = !text;
  }

  function actionItem(label, action, id) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#';
    a.textContent = label;
    a.dataset.action = action;
    a.dataset.id = id;
    li.appendChild(a);
    return li;
  }

  function statusBadge(status, label) {
    const badge = document.createElement('span');
    badge.className = 'status status-' + status;
    badge.textContent = label;
    return badge;
  }

  function fullName(u) {
    return [u.first_name, u.last_name].filter(Boolean).join(' ') || '(no name)';
  }

  function fillSelect(select, entries) {
    entries.forEach(([value, label]) => {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      select.appendChild(opt);
    });
  }

  function userRow(u) {
    const tr = tbody.insertRow();

    tr.insertCell().textContent = u.id === myId ? fullName(u) + ' (you)' : fullName(u);
    tr.insertCell().textContent = u.email || '';

    // Role: super admins get a dropdown for everyone else, everyone else sees plain text
    const roleCell = tr.insertCell();
    if (isSuper && u.id !== myId) {
      const sel = document.createElement('select');
      sel.className = 'role-select';
      sel.dataset.id = u.id;
      sel.setAttribute('aria-label', 'Role for ' + (u.email || 'user'));
      fillSelect(sel, Object.entries(ROLE_LABELS));
      sel.value = u.role;
      roleCell.appendChild(sel);
    } else {
      roleCell.textContent = ROLE_LABELS[u.role] || cap(u.role);
    }

    tr.insertCell().appendChild(statusBadge(u.status, STATUS_LABELS[u.status] || cap(u.status)));

    const actionsCell = tr.insertCell();
    const ul = document.createElement('ul');
    ul.className = 'row-actions';

    if (u.id === myId) {
      if (isSuper) ul.appendChild(actionItem('Edit', 'edit', u.id));
    } else if (canManage(u)) {
      if (u.status === 'pending') {
        ul.appendChild(actionItem('Approve', 'approve', u.id));
        ul.appendChild(actionItem('Reject', 'reject', u.id));
      } else {
        if (u.status === 'approved') ul.appendChild(actionItem('Block', 'block', u.id));
        else ul.appendChild(actionItem(u.status === 'blocked' ? 'Unblock' : 'Approve', 'approve', u.id));
        // Rights are available for every role. For now only "user" accounts are limited by them;
        // admins and super admins keep full access, so their rights are saved for later.
        ul.appendChild(actionItem('Rights', 'rights', u.id));
        ul.appendChild(actionItem('Edit', 'edit', u.id));
      }
    }

    if (ul.children.length) actionsCell.appendChild(ul);
    else actionsCell.textContent = '—';
  }

  // Someone an admin added who has not registered yet
  function inviteRow(inv) {
    const tr = tbody.insertRow();
    tr.insertCell().textContent = fullName(inv);
    tr.insertCell().textContent = inv.email;
    tr.insertCell().textContent = ROLE_LABELS[inv.role] || cap(inv.role);
    tr.insertCell().appendChild(statusBadge('invited', 'Not registered yet'));

    const actionsCell = tr.insertCell();
    if (isSuper || inv.role === 'user') {
      const ul = document.createElement('ul');
      ul.className = 'row-actions';
      ul.appendChild(actionItem('Resend email', 'resend-invite', inv.email));
      ul.appendChild(actionItem('Cancel', 'cancel-invite', inv.email));
      actionsCell.appendChild(ul);
    } else {
      actionsCell.textContent = '—';
    }
  }

  function render() {
    tbody.replaceChildren();

    if (users.length === 0 && invites.length === 0) {
      const tr = tbody.insertRow();
      const td = tr.insertCell();
      td.colSpan = 5;
      td.textContent = 'No users yet.';
      return;
    }

    // Order: pending requests, then people added but not registered, then everyone else (newest first)
    const order = { pending: 0, approved: 1, blocked: 2, rejected: 3 };
    const sorted = [...users].sort((a, b) =>
      (order[a.status] ?? 9) - (order[b.status] ?? 9) ||
      new Date(b.created_at) - new Date(a.created_at));

    sorted.filter((u) => u.status === 'pending').forEach(userRow);
    [...invites]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .forEach(inviteRow);
    sorted.filter((u) => u.status !== 'pending').forEach(userRow);
  }

  async function loadUsers() {
    const [usersRes, invitesRes] = await Promise.all([
      db.from('profiles').select('id, email, first_name, last_name, role, status, rights, created_at'),
      db.from('invites').select('email, first_name, last_name, role, status, created_at'),
    ]);
    if (usersRes.error) {
      showMessage('Could not load users: ' + usersRes.error.message, true);
      return;
    }
    users = usersRes.data;
    // If invites cannot be loaded (for example the SQL was not run yet), still show the users
    invites = invitesRes.error ? [] : invitesRes.data;
    if (invitesRes.error) console.error('Invites error:', invitesRes.error.message);
    render();
  }

  // Save changes for one user, then refresh the list.
  // Pass an error element when saving from a pop-up so the error shows inside the pop-up.
  async function updateUser(id, changes, okText, errorEl) {
    showMessage('');
    if (errorEl) errorEl.hidden = true;
    const { data, error } = await db.from('profiles').update(changes).eq('id', id).select();
    if (error || !data || data.length === 0) {
      // Zero rows updated with no error means the security rules refused it
      const text = 'Could not save the change' +
        (error ? ': ' + error.message : '. You may not have permission for that user.');
      if (errorEl) { errorEl.textContent = text; errorEl.hidden = false; }
      else showMessage(text, true);
      render();                                  // reset any dropdown back to the saved value
      return false;
    }
    showMessage(okText, false);
    await loadUsers();
    return true;
  }

  // Email the person to say their account was approved. The link in the email opens the Start-Up page.
  // (Uses Supabase's own mailer; the wording is set in Authentication > Emails > Templates > Magic Link.)
  async function sendApprovalEmail(email) {
    if (!email) return { ok: false, error: 'no email address' };
    const { error } = await db.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: new URL('Start-Up%20Page.html', window.location.href).href,
      },
    });
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  // Email an invitation. This creates the person's login (the database trigger applies the role and
  // status saved by Add User) and sends a link. The link takes them to a page to choose a password.
  async function sendInvitationEmail(email, first, last) {
    const { error } = await db.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: new URL('Start-Up%20Page.html', window.location.href).href,
        data: { first_name: first || '', last_name: last || '', invited: true },
      },
    });
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  // Every X / Cancel button in a pop-up closes that pop-up
  document.querySelectorAll('dialog [data-close]').forEach((btn) =>
    btn.addEventListener('click', () => btn.closest('dialog').close()));

  /* ----- Edit User pop-up ----- */

  fillSelect(editRole, Object.entries(ROLE_LABELS));
  fillSelect(editStatus, Object.entries(STATUS_LABELS));

  function openEdit(user) {
    editingId = user.id;
    const self = user.id === myId;
    document.getElementById('edit-first').value = user.first_name || '';
    document.getElementById('edit-last').value  = user.last_name || '';
    document.getElementById('edit-email').value = user.email || '';   // read-only: it is the login email
    editRole.value   = user.role;
    editStatus.value = user.status;
    editRole.disabled   = self || !isSuper;      // only super admins change roles
    editStatus.disabled = self;                  // nobody changes their own status
    editError.hidden = true;
    editDlg.showModal();
  }

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = users.find((u) => u.id === editingId);
    if (!user) return;

    const changes = {
      first_name: document.getElementById('edit-first').value.trim(),
      last_name:  document.getElementById('edit-last').value.trim(),
    };
    if (user.id !== myId) {
      changes.status = editStatus.value;
      if (isSuper) changes.role = editRole.value;
    }

    const submit = editForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    const ok = await updateUser(editingId, changes, 'User updated.', editError);
    submit.disabled = false;
    if (ok) editDlg.close();
  });

  /* ----- Rights pop-up ----- */

  function openRights(user) {
    rightsId = user.id;
    const current = new Set(user.rights || []);
    rightsTitle.textContent = 'Rights — ' + fullName(user);
    rightsSub.textContent = (user.email || '') +
      (user.role !== 'user' ? ' · Saved for later: admins and super admins currently have full access.' : '');
    rightsError.hidden = true;
    rightsGroups.replaceChildren();

    RIGHTS_CATALOG.forEach((group) => {
      const box = document.createElement('div');
      box.className = 'rights-group';

      // Header: module checkbox + All / None buttons
      const head = document.createElement('div');
      head.className = 'rights-head';

      const title = document.createElement('label');
      title.className = 'rights-title';
      const groupCb = document.createElement('input');
      groupCb.type = 'checkbox';
      groupCb.value = group.key;
      groupCb.checked = current.has(group.key);
      title.append(groupCb, document.createTextNode(group.label));

      const quick = document.createElement('div');
      quick.className = 'rights-quick';
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.textContent = 'All';
      const noneBtn = document.createElement('button');
      noneBtn.type = 'button';
      noneBtn.textContent = 'None';
      quick.append(allBtn, noneBtn);
      head.append(title, quick);

      // The individual rights
      const grid = document.createElement('div');
      grid.className = 'rights-grid';
      const itemCbs = group.items.map(([key, label]) => {
        const row = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = group.key + '.' + key;
        cb.checked = current.has(cb.value);
        row.append(cb, document.createTextNode(label));
        grid.appendChild(row);
        return cb;
      });

      // Details are only available when the module itself is ticked
      function sync() {
        const on = groupCb.checked;
        itemCbs.forEach((cb) => {
          cb.disabled = !on;
          if (!on) cb.checked = false;
          cb.parentElement.classList.toggle('is-disabled', !on);
        });
      }
      groupCb.addEventListener('change', sync);
      allBtn.addEventListener('click', () => { groupCb.checked = true; sync(); itemCbs.forEach((cb) => { cb.checked = true; }); });
      noneBtn.addEventListener('click', () => { itemCbs.forEach((cb) => { cb.checked = false; }); });
      sync();

      box.append(head, grid);
      rightsGroups.appendChild(box);
    });

    rightsGroups.scrollTop = 0;
    rightsDlg.showModal();
  }

  rightsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = users.find((u) => u.id === rightsId);
    if (!user) return;
    const checked = [...rightsGroups.querySelectorAll('input[type="checkbox"]:checked')].map((cb) => cb.value);

    const submit = rightsForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    const ok = await updateUser(rightsId, { rights: checked },
      'Rights saved for ' + (user.email || 'this user') + '.', rightsError);
    submit.disabled = false;
    if (ok) rightsDlg.close();
  });

  /* ----- Table actions ----- */

  tbody.addEventListener('click', async (e) => {
    const link = e.target.closest('a[data-action]');
    if (!link) return;
    e.preventDefault();

    if (link.dataset.action === 'resend-invite') {
      const inv = invites.find((i) => i.email === link.dataset.id);
      if (!inv) return;
      showMessage('');
      const sent = await sendInvitationEmail(inv.email, inv.first_name, inv.last_name);
      showMessage(sent.ok
        ? 'Invitation email sent to ' + inv.email + '.'
        : 'The invitation email could not be sent: ' + sent.error, !sent.ok);
      await loadUsers();
      return;
    }

    if (link.dataset.action === 'cancel-invite') {
      const email = link.dataset.id;
      if (!confirm('Cancel the pre-registration for ' + email + '?')) return;
      showMessage('');
      const { data, error } = await db.from('invites').delete().eq('email', email).select();
      if (error || !data || data.length === 0) {
        showMessage('Could not cancel' + (error ? ': ' + error.message : '. You may not have permission.'), true);
        return;
      }
      showMessage('Pre-registration cancelled for ' + email + '.', false);
      await loadUsers();
      return;
    }

    const user = users.find((u) => u.id === link.dataset.id);
    if (!user) return;
    if (!canManage(user) && !(user.id === myId && isSuper)) return;
    const who = user.email || 'this user';

    switch (link.dataset.action) {
      case 'approve': {
        const wasBlocked = user.status === 'blocked';
        const ok = await updateUser(user.id, { status: 'approved' },
          wasBlocked ? who + ' has been unblocked and is active again.' : who + ' is now active.');
        // Tell the person their account was approved (not needed when simply unblocking)
        if (ok && !wasBlocked) {
          const sent = await sendApprovalEmail(user.email);
          showMessage(sent.ok
            ? who + ' is now active. An approval email was sent to them.'
            : who + ' is now active, but the approval email could not be sent: ' + sent.error, !sent.ok);
        }
        break;
      }
      case 'reject':
        if (confirm('Reject the registration for ' + who + '?'))
          await updateUser(user.id, { status: 'rejected' }, 'Registration rejected for ' + who + '.');
        break;
      case 'block':
        await updateUser(user.id, { status: 'blocked' }, who + ' has been blocked.');
        break;
      case 'rights':
        openRights(user);
        break;
      case 'edit':
        openEdit(user);
        break;
    }
  });

  // Super admins change roles with the dropdown in the Role column
  tbody.addEventListener('change', async (e) => {
    const sel = e.target.closest('select.role-select');
    if (!sel) return;
    const user = users.find((u) => u.id === sel.dataset.id);
    if (!user || !isSuper) return;

    const next = sel.value;
    if (next === user.role) return;

    const who = user.email || 'this user';
    if (confirm('Change ' + who + ' from ' + ROLE_LABELS[user.role] + ' to ' + ROLE_LABELS[next] + '?')) {
      await updateUser(user.id, { role: next }, who + ' is now ' + ROLE_LABELS[next] + '.');
    } else {
      render();                                  // put the dropdown back
    }
  });

  /* ----- Add User pop-up ----- */

  // Super admins can add any role; admins can only add the "user" role
  const allowedRoles = isSuper ? ['user', 'admin', 'superadmin'] : ['user'];
  fillSelect(addRole, allowedRoles.map((value) => [value, ROLE_LABELS[value]]));

  document.getElementById('add-user-btn').addEventListener('click', () => {
    addError.hidden = true;
    addDlg.showModal();
    document.getElementById('add-first').focus();
  });
  addDlg.addEventListener('close', () => { addForm.reset(); addError.hidden = true; });

  function showAddError(text) {
    addError.textContent = text;
    addError.hidden = false;
  }

  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addError.hidden = true;

    const email = document.getElementById('add-email').value.trim().toLowerCase();
    const first = document.getElementById('add-first').value.trim();
    const last  = document.getElementById('add-last').value.trim();
    const role  = addRole.value;
    const status = document.getElementById('add-status').value;

    if (users.some((u) => (u.email || '').toLowerCase() === email)) {
      showAddError('A user with this email already exists.');
      return;
    }

    const submit = addForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    const { error } = await db.from('invites').insert({
      email, first_name: first, last_name: last, role, status,
    });
    submit.disabled = false;

    if (error) {
      showAddError(error.code === '23505'
        ? 'This email has already been added.'
        : 'Could not add the user: ' + error.message);
      return;
    }

    addDlg.close();
    const sent = await sendInvitationEmail(email, first, last);
    const detail = ' They will get the ' + ROLE_LABELS[role] + ' role and "' + STATUS_LABELS[status] + '" status.';
    showMessage(sent.ok
      ? email + ' was added and an invitation email was sent. They click the link to choose a password.' + detail
      : email + ' was added, but the invitation email could not be sent: ' + sent.error +
        '. Use "Resend email" later, or ask them to register with this email.' + detail, !sent.ok);
    await loadUsers();
  });

  loadUsers();
}

/* =====================================================
   CUSTOMERS PAGE: list, search, add, edit, deactivate, delete
   Uses the course table "customer" (custno, custname, address, payterm) plus an "active" flag.
   Everyone approved can add and edit. Only admins and super admins can see inactive customers,
   deactivate / activate, and delete (a soft delete). The database enforces the same rules
   (customer_app.sql).
   ===================================================== */
async function initCustomers(me) {
  const tbody = document.getElementById('customers-body');
  if (!tbody) return;                          // not on the Customers page

  const canAdmin = ['admin', 'superadmin'].includes(me.role);

  const message   = document.getElementById('customers-message');
  const searchBox = document.getElementById('customer-search');
  const tabsEl    = document.getElementById('customer-tabs');
  const addBtn    = document.getElementById('add-customer-btn');
  const dlg       = document.getElementById('customer-dialog');
  const form      = document.getElementById('customer-form');
  const titleEl   = document.getElementById('customer-title');
  const subEl     = document.getElementById('customer-sub');
  const saveBtn   = document.getElementById('customer-save');
  const errorBox  = document.getElementById('customer-error');
  const inNo      = document.getElementById('cust-no');
  const inName    = document.getElementById('cust-name');
  const inAddress = document.getElementById('cust-address');
  const inTerms   = document.getElementById('cust-terms');

  let customers = [];
  let view = 'active';                         // active | inactive | all (admins only)
  let editingNo = null;                        // custno being edited (null = adding)

  tabsEl.hidden = !canAdmin;                   // the filter tabs are for admins and super admins

  function showMessage(text, isError) {
    message.textContent = text;
    message.className = 'users-message' + (isError ? ' is-error' : '');
    message.hidden = !text;
  }

  function actionItem(label, action, id) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#';
    a.textContent = label;
    a.dataset.action = action;
    a.dataset.id = id;
    li.appendChild(a);
    return li;
  }

  // Suggest the next customer number, e.g. C0083 after C0082
  function nextCustNo() {
    let max = 0;
    customers.forEach((c) => {
      const m = /^C(\d+)$/i.exec(c.custno);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'C' + String(max + 1).padStart(4, '0');
  }

  function visibleRows() {
    const q = searchBox.value.trim().toLowerCase();
    return customers.filter((c) => {
      if (canAdmin) {
        if (view === 'active' && !c.active) return false;
        if (view === 'inactive' && c.active) return false;
      } else if (!c.active) {
        return false;                          // users only ever see active customers
      }
      if (!q) return true;
      return [c.custno, c.custname, c.address, c.payterm]
        .some((v) => (v || '').toLowerCase().includes(q));
    });
  }

  function updateTabs() {
    const counts = {
      active:   customers.filter((c) => c.active).length,
      inactive: customers.filter((c) => !c.active).length,
      all:      customers.length,
    };
    tabsEl.querySelectorAll('button[data-view]').forEach((btn) => {
      const v = btn.dataset.view;
      btn.textContent = v.charAt(0).toUpperCase() + v.slice(1) + ' (' + counts[v] + ')';
      btn.classList.toggle('is-active', v === view);
    });
  }

  function render() {
    if (canAdmin) updateTabs();
    tbody.replaceChildren();

    const rows = visibleRows().sort((a, b) =>
      a.custno.localeCompare(b.custno, undefined, { numeric: true, sensitivity: 'base' }));

    if (rows.length === 0) {
      const tr = tbody.insertRow();
      const td = tr.insertCell();
      td.colSpan = 7;
      td.textContent = customers.length === 0
        ? 'No customers yet. Click "+ Add Customer" to create one.'
        : 'No customers match.';
      return;
    }

    rows.forEach((c) => {
      const tr = tbody.insertRow();
      tr.insertCell().textContent = c.custno;
      tr.insertCell().textContent = c.custname;
      tr.insertCell().textContent = c.address || '';
      tr.insertCell().textContent = c.payterm || '';

      const badge = document.createElement('span');
      badge.className = 'status ' + (c.active ? 'status-approved' : 'status-inactive');
      badge.textContent = c.active ? 'Active' : 'Inactive';
      tr.insertCell().appendChild(badge);

      // Stamp is written by the database, e.g. "EDIT someone@neu.edu.ph 2026-12-10 11:18 AM"
      const stampCell = tr.insertCell();
      stampCell.className = 'stamp-cell';
      stampCell.textContent = c.stamp || '';

      const ul = document.createElement('ul');
      ul.className = 'row-actions';
      ul.appendChild(actionItem('Edit', 'edit', c.custno));
      if (canAdmin) {
        ul.appendChild(actionItem(c.active ? 'Deactivate' : 'Activate', 'toggle', c.custno));
        ul.appendChild(actionItem('Delete', 'delete', c.custno));
      }
      tr.insertCell().appendChild(ul);
    });
  }

  async function loadCustomers() {
    const { data, error } = await db
      .from('customer')
      .select('custno, custname, address, payterm, active, stamp')
      .eq('is_deleted', false);
    if (error) {
      showMessage('Could not load customers: ' + error.message, true);
      return;
    }
    customers = data;
    render();
  }

  function friendlyError(error, fallback) {
    if (!error) return fallback + '. You may not have permission.';
    if (error.code === '23505') return 'That customer number is already used. Please choose another.';
    if (error.code === '23514') return 'Payment terms must be COD, 30D or 45D.';
    if (error.code === '22001') return 'A value is too long (name: 20 characters, address: 50).';
    return fallback + ': ' + error.message;
  }

  /* ----- Add / Edit pop-up ----- */

  function openForm(customer) {
    editingNo = customer ? customer.custno : null;
    titleEl.textContent = customer ? 'Edit Customer' : 'Add Customer';
    subEl.textContent   = customer ? 'Update customer details' : 'Enter new customer details';
    saveBtn.textContent = customer ? 'Update Customer' : 'Save Customer';
    inNo.value      = customer ? customer.custno : nextCustNo();
    inNo.disabled   = Boolean(customer);       // the number links to sales, so it cannot change
    inName.value    = customer ? customer.custname : '';
    inAddress.value = customer ? (customer.address || '') : '';
    inTerms.value   = customer ? (customer.payterm || '') : '';
    errorBox.hidden = true;
    dlg.showModal();
    (customer ? inName : inNo).focus();
  }

  addBtn.addEventListener('click', () => openForm(null));
  document.querySelectorAll('dialog [data-close]').forEach((btn) =>
    btn.addEventListener('click', () => btn.closest('dialog').close()));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.hidden = true;

    const row = {
      custname: inName.value.trim(),
      address:  inAddress.value.trim() || null,
      payterm:  inTerms.value,
    };

    saveBtn.disabled = true;
    const result = editingNo
      ? await db.from('customer').update(row).eq('custno', editingNo).select()
      : await db.from('customer').insert({ custno: inNo.value.trim().toUpperCase(), ...row }).select();
    saveBtn.disabled = false;

    if (result.error || !result.data || result.data.length === 0) {
      errorBox.textContent = friendlyError(result.error, 'Could not save the customer');
      errorBox.hidden = false;
      return;
    }

    dlg.close();
    showMessage(editingNo ? 'Customer updated.' : 'Customer added.', false);
    await loadCustomers();
  });

  /* ----- Table actions, tabs, search ----- */

  tbody.addEventListener('click', async (e) => {
    const link = e.target.closest('a[data-action]');
    if (!link) return;
    e.preventDefault();

    const customer = customers.find((c) => c.custno === link.dataset.id);
    if (!customer) return;
    showMessage('');

    switch (link.dataset.action) {
      case 'edit':
        openForm(customer);
        break;

      case 'toggle': {
        if (!canAdmin) return;
        const next = !customer.active;
        const { data, error } = await db.from('customer')
          .update({ active: next }).eq('custno', customer.custno).select();
        if (error || !data || data.length === 0) {
          showMessage(friendlyError(error, 'Could not change the status'), true);
          return;
        }
        showMessage(customer.custname + (next ? ' is now active.' : ' was deactivated.'), false);
        await loadCustomers();
        break;
      }

      case 'delete': {
        if (!canAdmin) return;
        if (!confirm('Delete ' + customer.custno + ' (' + customer.custname + ')? It will be removed from the list. A database administrator can restore it.')) return;
        const { error } = await db.rpc('delete_customer', { p_custno: customer.custno });
        if (error) {
          showMessage(/Cannot delete/i.test(error.message)
            ? 'This customer still has active sales records and cannot be deleted. Deactivate it instead.'
            : 'Could not delete the customer: ' + error.message, true);
          return;
        }
        showMessage(customer.custname + ' was deleted.', false);
        await loadCustomers();
        break;
      }
    }
  });

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    view = btn.dataset.view;
    render();
  });

  searchBox.addEventListener('input', render);

  loadCustomers();
}

/* =====================================================
   PRODUCTS PAGE: list, search, add, edit, delete, price history
   Uses the course tables "product" and "pricehist".
   Everyone approved can add, edit, delete and manage prices. Admins and super admins also see the
   Status and Stamp columns, the Active / Inactive / All tabs, and can restore deleted products.
   Delete is a soft delete. The database enforces the same rules (product_app.sql).
   ===================================================== */
async function initProducts(me) {
  const tbody = document.getElementById('products-body');
  if (!tbody) return;                          // not on the Products page

  const canAdmin = ['admin', 'superadmin'].includes(me.role);
  const UNITS = [
    ['pc', 'pc (piece)'], ['ea', 'ea (each)'], ['mtr', 'mtr (meter)'],
    ['pkg', 'pkg (package)'], ['ltr', 'ltr (liter)'],
  ];
  const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n));
  const today = () => new Date().toLocaleDateString('en-CA');          // YYYY-MM-DD

  const message    = document.getElementById('products-message');
  const searchBox  = document.getElementById('product-search');
  const tabsEl     = document.getElementById('product-tabs');
  const addBtn     = document.getElementById('add-product-btn');
  const dlg        = document.getElementById('product-dialog');
  const form       = document.getElementById('product-form');
  const titleEl    = document.getElementById('product-title');
  const subEl      = document.getElementById('product-sub');
  const saveBtn    = document.getElementById('product-save');
  const errorBox   = document.getElementById('product-error');
  const inCode     = document.getElementById('prod-code');
  const inDesc     = document.getElementById('prod-desc');
  const inUnit     = document.getElementById('prod-unit');
  const pricesDlg  = document.getElementById('prices-dialog');
  const pricesTitle = document.getElementById('prices-title');
  const pricesSub  = document.getElementById('prices-sub');
  const pricesBody = document.getElementById('prices-body');
  const addPriceBtn = document.getElementById('add-price-btn');
  const priceDlg   = document.getElementById('price-dialog');
  const priceForm  = document.getElementById('price-form');
  const priceTitle = document.getElementById('price-title');
  const priceSave  = document.getElementById('price-save');
  const priceError = document.getElementById('price-error');
  const inDate     = document.getElementById('price-date');
  const inPrice    = document.getElementById('price-amount');

  let products = [];
  let prices = [];
  let view = 'active';                         // active | inactive | all (admins only)
  let editingCode = null;                      // product being edited (null = adding)
  let pricesCode = null;                       // product whose price history is open
  let editingPriceDate = null;                 // price being edited (null = adding)

  // Users do not see the Status and Stamp columns or the filter tabs
  if (!canAdmin) document.querySelectorAll('[data-admin-only]').forEach((el) => el.remove());
  tabsEl.hidden = !canAdmin;
  UNITS.forEach(([value, label]) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    inUnit.appendChild(opt);
  });

  function showMessage(text, isError) {
    message.textContent = text;
    message.className = 'users-message' + (isError ? ' is-error' : '');
    message.hidden = !text;
  }

  function actionItem(label, action, id, extra) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#';
    a.textContent = label;
    a.dataset.action = action;
    a.dataset.id = id;
    if (extra) a.dataset.date = extra;
    li.appendChild(a);
    return li;
  }

  // The price that applies today: the latest price whose effective date is not in the future
  function currentPrice(code) {
    const t = today();
    return prices
      .filter((p) => p.prodcode === code && !p.is_deleted && p.effdate <= t)
      .sort((a, b) => b.effdate.localeCompare(a.effdate))[0] || null;
  }

  function visibleRows() {
    const q = searchBox.value.trim().toLowerCase();
    return products.filter((p) => {
      if (canAdmin) {
        if (view === 'active' && p.is_deleted) return false;
        if (view === 'inactive' && !p.is_deleted) return false;
      } else if (p.is_deleted) {
        return false;                          // users only ever see active products
      }
      if (!q) return true;
      return [p.prodcode, p.description, p.unit].some((v) => (v || '').toLowerCase().includes(q));
    });
  }

  function updateTabs() {
    const counts = {
      active:   products.filter((p) => !p.is_deleted).length,
      inactive: products.filter((p) => p.is_deleted).length,
      all:      products.length,
    };
    tabsEl.querySelectorAll('button[data-view]').forEach((btn) => {
      const v = btn.dataset.view;
      btn.textContent = v.charAt(0).toUpperCase() + v.slice(1) + ' (' + counts[v] + ')';
      btn.classList.toggle('is-active', v === view);
    });
  }

  function render() {
    if (canAdmin) updateTabs();
    tbody.replaceChildren();
    const columns = canAdmin ? 7 : 5;

    const rows = visibleRows().sort((a, b) =>
      a.prodcode.localeCompare(b.prodcode, undefined, { numeric: true, sensitivity: 'base' }));

    if (rows.length === 0) {
      const tr = tbody.insertRow();
      const td = tr.insertCell();
      td.colSpan = columns;
      td.textContent = products.length === 0
        ? 'No products yet. Click "+ Add Product" to create one.'
        : 'No products match.';
      return;
    }

    rows.forEach((p) => {
      const tr = tbody.insertRow();
      const codeCell = tr.insertCell();
      codeCell.textContent = p.prodcode;
      codeCell.className = 'code-cell';
      tr.insertCell().textContent = p.description || '';
      tr.insertCell().textContent = p.unit || '';

      const cur = p.is_deleted ? null : currentPrice(p.prodcode);
      tr.insertCell().textContent = cur ? money(cur.unitprice) : '—';

      if (canAdmin) {
        const badge = document.createElement('span');
        badge.className = 'status ' + (p.is_deleted ? 'status-inactive' : 'status-approved');
        badge.textContent = p.is_deleted ? 'Inactive' : 'Active';
        tr.insertCell().appendChild(badge);

        const stampCell = tr.insertCell();
        stampCell.className = 'stamp-cell';
        stampCell.textContent = p.stamp || '';
      }

      const ul = document.createElement('ul');
      ul.className = 'row-actions';
      if (p.is_deleted) {
        ul.appendChild(actionItem('Restore', 'restore', p.prodcode));
      } else {
        ul.appendChild(actionItem('Prices', 'prices', p.prodcode));
        ul.appendChild(actionItem('Edit', 'edit', p.prodcode));
        ul.appendChild(actionItem('Delete', 'delete', p.prodcode));
      }
      tr.insertCell().appendChild(ul);
    });
  }

  async function loadAll() {
    const [prodRes, priceRes] = await Promise.all([
      db.from('product').select('prodcode, description, unit, is_deleted, stamp'),
      db.from('pricehist').select('prodcode, effdate, unitprice, is_deleted'),
    ]);
    if (prodRes.error || priceRes.error) {
      showMessage('Could not load products: ' + (prodRes.error || priceRes.error).message, true);
      return;
    }
    products = prodRes.data;
    prices = priceRes.data;
    render();
    if (pricesDlg.open) renderPrices();
  }

  function productError(error, fallback) {
    if (!error) return fallback + '. You may not have permission.';
    if (error.code === '23505') return 'That product code is already used (it may belong to a deleted product).';
    if (error.code === '23514') return 'Please choose one of the listed units.';
    if (error.code === '22001') return 'A value is too long (code: 6 characters, description: 30).';
    return fallback + ': ' + error.message;
  }

  /* ----- Add / Edit product pop-up ----- */

  function openForm(product) {
    editingCode = product ? product.prodcode : null;
    titleEl.textContent = product ? 'Edit Product' : 'Add Product';
    subEl.textContent   = product ? 'Update product details' : 'Enter new product details';
    saveBtn.textContent = product ? 'Update Product' : 'Save Product';
    inCode.value = product ? product.prodcode : '';
    inCode.disabled = Boolean(product);        // the code links to sales and prices, so it cannot change
    inDesc.value = product ? (product.description || '') : '';
    inUnit.value = product ? (product.unit || '') : '';
    errorBox.hidden = true;
    dlg.showModal();
    (product ? inDesc : inCode).focus();
  }

  addBtn.addEventListener('click', () => openForm(null));
  document.querySelectorAll('dialog [data-close]').forEach((btn) =>
    btn.addEventListener('click', () => btn.closest('dialog').close()));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.hidden = true;

    const row = { description: inDesc.value.trim(), unit: inUnit.value };
    saveBtn.disabled = true;
    const result = editingCode
      ? await db.from('product').update(row).eq('prodcode', editingCode).select()
      : await db.from('product').insert({ prodcode: inCode.value.trim().toUpperCase(), ...row }).select();
    saveBtn.disabled = false;

    if (result.error || !result.data || result.data.length === 0) {
      errorBox.textContent = productError(result.error, 'Could not save the product');
      errorBox.hidden = false;
      return;
    }

    dlg.close();
    showMessage(editingCode ? 'Product updated.' : 'Product added.', false);
    await loadAll();
  });

  /* ----- Price history pop-up ----- */

  function renderPrices() {
    const product = products.find((p) => p.prodcode === pricesCode);
    if (!product) return;
    pricesTitle.textContent = 'Price History — ' + product.prodcode;
    pricesSub.textContent = (product.description || '') + ' · Unit: ' + (product.unit || '');

    const cur = currentPrice(product.prodcode);
    const rows = prices
      .filter((p) => p.prodcode === product.prodcode && !p.is_deleted)
      .sort((a, b) => b.effdate.localeCompare(a.effdate));

    pricesBody.replaceChildren();
    if (rows.length === 0) {
      const tr = pricesBody.insertRow();
      const td = tr.insertCell();
      td.colSpan = 3;
      td.textContent = 'No prices yet. Click "+ Add Price".';
      return;
    }

    rows.forEach((r) => {
      const tr = pricesBody.insertRow();
      const dateCell = tr.insertCell();
      dateCell.textContent = r.effdate;
      if (cur && cur.effdate === r.effdate) {
        const tag = document.createElement('span');
        tag.className = 'status status-approved';
        tag.style.marginLeft = '8px';
        tag.textContent = 'Current';
        dateCell.appendChild(tag);
      }

      const priceCell = tr.insertCell();
      priceCell.textContent = money(r.unitprice);
      priceCell.className = 'code-cell';

      const ul = document.createElement('ul');
      ul.className = 'row-actions';
      ul.appendChild(actionItem('Edit', 'price-edit', r.prodcode, r.effdate));
      ul.appendChild(actionItem('Delete', 'price-delete', r.prodcode, r.effdate));
      tr.insertCell().appendChild(ul);
    });
  }

  function openPrices(code) {
    pricesCode = code;
    renderPrices();
    pricesDlg.showModal();
  }

  function openPriceForm(row) {
    editingPriceDate = row ? row.effdate : null;
    priceTitle.textContent = row ? 'Edit Price' : 'Add Price';
    priceSave.textContent  = row ? 'Update Price' : 'Save Price';
    inDate.value  = row ? row.effdate : today();
    inPrice.value = row ? Number(row.unitprice).toFixed(2) : '';
    priceError.hidden = true;
    priceDlg.showModal();
    inPrice.focus();
  }

  addPriceBtn.addEventListener('click', () => openPriceForm(null));

  function priceErrorText(error) {
    if (!error) return 'Could not save the price. You may not have permission.';
    if (error.code === '23505' || /already exists/i.test(error.message)) return 'A price for that date already exists for this product.';
    if (error.code === '23514') return 'The price must be greater than zero.';
    return 'Could not save the price: ' + error.message;
  }

  priceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    priceError.hidden = true;
    const effdate = inDate.value;
    const unitprice = Number(inPrice.value);

    priceSave.disabled = true;
    let error = null;
    if (editingPriceDate) {
      const res = await db.from('pricehist').update({ effdate, unitprice })
        .eq('prodcode', pricesCode).eq('effdate', editingPriceDate).select();
      error = res.error || (res.data && res.data.length ? null : { message: 'not allowed' });
    } else {
      const res = await db.rpc('add_price', { p_prodcode: pricesCode, p_effdate: effdate, p_unitprice: unitprice });
      error = res.error;
    }
    priceSave.disabled = false;

    if (error) {
      priceError.textContent = priceErrorText(error.message === 'not allowed' ? null : error);
      priceError.hidden = false;
      return;
    }

    priceDlg.close();
    await loadAll();
  });

  pricesBody.addEventListener('click', async (e) => {
    const link = e.target.closest('a[data-action]');
    if (!link) return;
    e.preventDefault();
    const row = prices.find((p) => p.prodcode === link.dataset.id && p.effdate === link.dataset.date && !p.is_deleted);
    if (!row) return;

    if (link.dataset.action === 'price-edit') {
      openPriceForm(row);
    } else if (link.dataset.action === 'price-delete') {
      if (!confirm('Delete the price ' + money(row.unitprice) + ' effective ' + row.effdate + '?')) return;
      const { error } = await db.rpc('delete_price', { p_prodcode: row.prodcode, p_effdate: row.effdate });
      if (error) {
        showMessage('Could not delete the price: ' + error.message, true);
        return;
      }
      await loadAll();
    }
  });

  /* ----- Table actions, tabs, search ----- */

  tbody.addEventListener('click', async (e) => {
    const link = e.target.closest('a[data-action]');
    if (!link) return;
    e.preventDefault();

    const product = products.find((p) => p.prodcode === link.dataset.id);
    if (!product) return;
    showMessage('');

    switch (link.dataset.action) {
      case 'prices':
        openPrices(product.prodcode);
        break;

      case 'edit':
        openForm(product);
        break;

      case 'delete': {
        if (!confirm('Delete ' + product.prodcode + ' (' + product.description + ')? Its price history is hidden with it. An admin can restore it.')) return;
        const { error } = await db.rpc('delete_product', { p_prodcode: product.prodcode });
        if (error) {
          showMessage(/Cannot delete/i.test(error.message)
            ? 'This product is used in sales records and cannot be deleted.'
            : 'Could not delete the product: ' + error.message, true);
          return;
        }
        showMessage(product.description + ' was deleted.', false);
        await loadAll();
        break;
      }

      case 'restore': {
        if (!canAdmin) return;
        const { error } = await db.rpc('restore_product', { p_prodcode: product.prodcode });
        if (error) {
          showMessage('Could not restore the product: ' + error.message, true);
          return;
        }
        showMessage(product.description + ' was restored.', false);
        await loadAll();
        break;
      }
    }
  });

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    view = btn.dataset.view;
    render();
  });

  searchBox.addEventListener('input', render);

  loadAll();
}

initSignIn();
initRegister();
initNewPassword();
initAdmin().then((me) => {
  if (!me) return;
  initUserManagement(me);
  initCustomers(me);
  initProducts(me);
});