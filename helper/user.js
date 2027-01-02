import API from "../util/api";

const UserHelper = {
  /**
   * Change the signed-in user's own password.
   *
   * The account is taken from the token server-side — there is nothing here
   * to aim at another user. A wrong current password comes back as a
   * rejection carrying the server's wording, so the caller can show the
   * reason rather than a generic failure.
   */
  changePassword: (currentPassword, newPassword) =>
    new Promise(function (resolve, reject) {
      API.post("/user/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      })
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not change password"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => {
          reject(err);
        });
    }),

  // ---- Stage 0A: setup links and server-side logout ------------------------

  /** Redeem a setup/reset token (Stage 0A / B5). No session is needed. */
  setupPassword: (token, newPassword) =>
    new Promise(function (resolve, reject) {
      API.post("/user/setup-password", { token, new_password: newPassword })
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not set password"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),

  /**
   * Server-side logout (Stage 0A / C5). Best effort: the client clears its
   * own storage whether or not this reaches the server.
   */
  logout: () =>
    new Promise(function (resolve) {
      API.post("/user/logout")
        .then(() => resolve(true))
        .catch(() => resolve(false));
    }),

  // ---- Administrator: another employee's login -----------------------------

  /** Every active employee and login; `user_id` is null where there is no login yet. */
  getAccounts: () =>
    new Promise(function (resolve, reject) {
      API.get("/user/accounts")
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not load logins"));
            return;
          }
          resolve(res.data.data ?? []);
        })
        .catch((err) => reject(err));
    }),

  /** Create the login of an employee who has none, with its first password. */
  createLoginFor: (employeeId, newPassword, mustChange) =>
    new Promise(function (resolve, reject) {
      API.post(`/user/employee/${employeeId}/login`, {
        new_password: newPassword,
        must_change: mustChange,
      })
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not create login"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),

  /**
   * Set another account's password. With `mustChange` the employee has to
   * choose their own at the next sign-in.
   */
  setPasswordFor: (userId, newPassword, mustChange) =>
    new Promise(function (resolve, reject) {
      API.post(`/user/${userId}/set-password`, {
        new_password: newPassword,
        must_change: mustChange,
      })
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not change password"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),

  // ---- Telegram linking and Telegram-delivered reset (production) ---------

  /** Whether this user can receive a reset code, and whether the bot is set up. */
  getTelegramLink: () =>
    new Promise(function (resolve, reject) {
      API.get("/user/telegram-link")
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not read Telegram status"));
            return;
          }
          resolve({
            linked: res.data.linked === true,
            telegramUsername: res.data.telegram_username ?? null,
            linkedAt: res.data.linked_at ?? null,
            botConfigured: res.data.bot_configured === true,
          });
        })
        .catch((err) => reject(err));
    }),

  /**
   * A one-time `t.me` deep link. Opening it in Telegram is what completes
   * the link — the server only trusts a chat the bot itself heard from.
   */
  startTelegramLink: () =>
    new Promise(function (resolve, reject) {
      API.post("/user/telegram-link")
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not start linking"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),

  unlinkTelegram: () =>
    new Promise(function (resolve, reject) {
      API.delete("/user/telegram-link")
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not unlink"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),

  /**
   * Ask for a reset code.
   *
   * Resolves the same way whether or not the account exists or has Telegram
   * linked — the server will not say, so neither can this.
   */
  forgotPassword: (username) =>
    new Promise(function (resolve, reject) {
      API.post("/user/forgot-password", { username })
        .then((res) => resolve(res.data))
        .catch((err) => reject(err));
    }),

  /** Set a new password using a code delivered over Telegram. */
  resetPassword: (username, code, newPassword) =>
    new Promise(function (resolve, reject) {
      API.post("/user/reset-password", {
        username,
        code,
        new_password: newPassword,
      })
        .then((res) => {
          if (res.data?.code !== 200) {
            reject(new Error(res.data?.msg || "Could not reset password"));
            return;
          }
          resolve(res.data);
        })
        .catch((err) => reject(err));
    }),
};

export default UserHelper;
